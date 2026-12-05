import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyse, selectRuns } from './confirmatory.mjs';
import { externalErrors, lockDrift, plan } from './schedule.mjs';
import { waitingOnModel } from '../harness/lib.mjs';
import { CONDITIONS, CONTROL_CONDITIONS, CONTROLS, EXPERIMENTAL, RUNS_PER_CELL, TAG } from './study1.mjs';

const LOCK = {
  tag: TAG,
  poolSha256: 'pool',
  missions: Object.fromEntries([...EXPERIMENTAL, ...CONTROLS].map((m) => [m, `sha-${m}`])),
};

// A simulated study where truncation removes the skill (D300 late) and nothing else matters.
function line(mission, c, overrides = {}) {
  const truncated = c.label === 'D300 late';
  const hasSkill = c.code !== 'B';
  const invoked = hasSkill && !truncated && !CONTROLS.includes(mission);
  return {
    tag: TAG, mission, condition: c.code, dose: c.n, position: c.position,
    missionSha256: LOCK.missions[mission], poolSha256: LOCK.poolSha256, outsideReads: [],
    invoked, score: invoked ? 6 : 1, functional: true, regressions: false,
    costUsd: c.label === 'D300 early' ? 0.15 : 0.1,
    ...overrides,
  };
}

function fullStudy() {
  const lines = [];
  for (const mission of EXPERIMENTAL) for (const c of CONDITIONS) for (let i = 0; i < RUNS_PER_CELL; i += 1) lines.push(line(mission, c));
  for (const mission of CONTROLS) for (const c of CONTROL_CONDITIONS) for (let i = 0; i < RUNS_PER_CELL; i += 1) lines.push(line(mission, c));
  return lines;
}

test('detects a truncation effect in every mission and corrects with Holm', () => {
  const result = analyse(fullStudy(), LOCK);
  const [h1, h2, h3, h4] = result.confirmatory;
  assert.equal(h1.estimate, 1);
  assert.deepEqual(h1.ci, [1, 1]);
  assert.equal(h1.test.positive, 12);
  assert.equal(h1.test.p, 2 / 4096);
  assert.ok(h1.significant);
  assert.equal(h2.estimate, 0);
  assert.equal(h2.test.ties, 12);
  assert.equal(h2.significant, false);
  assert.equal(h3.estimate, 5);
  assert.ok(Math.abs(h4.estimate - 1.5) < 1e-9);
  assert.equal(result.completeness.short.length, 0);
});

test('secondary analyses see the mechanism and no dilution', () => {
  const result = analyse(fullStudy(), LOCK);
  const s1 = result.secondary.find((s) => s.id === 'S1');
  assert.equal(s1.estimate, 0); // D300+ recovers invocation
  assert.equal(result.dilutionSlope.estimate, 0);
  assert.equal(result.mediation.estimate, 0); // non-invoked runs score like B
  assert.ok(Math.abs(result.controls[0].costRatio - 1.5) < 1e-9);
  assert.equal(result.controls[0].functional.B, 1);
});

test('excludes runs by pre-registered rule and counts them', () => {
  const extra = [
    line('orders-refund', CONDITIONS[1], { missionSha256: 'old' }),
    line('orders-refund', CONDITIONS[1], { checkerError: 'boom' }),
    line('orders-refund', CONDITIONS[1], { outsideReads: ['Read'] }),
    line('orders-refund', CONDITIONS[1], { tag: null }),
    line('orders-refund', CONDITIONS[1], { poolSha256: 'other' }),
    line('orders-refund', CONDITIONS[1], { error: 'API Error: 529 overloaded' }),
  ];
  const { valid, excluded } = selectRuns(extra, LOCK);
  assert.equal(valid.length, 0);
  assert.deepEqual(excluded, { otherTag: 1, missionVersion: 1, pool: 1, externalError: 1, apiStall: 0, checkerError: 1, outsideReads: 1, unknownMission: 0, beyondCell: 0 });
});

test('agent errors count as results and extra runs beyond the cell size are dropped', () => {
  const c = CONDITIONS[1];
  const lines = [
    line('orders-refund', c, { error: 'error_max_turns' }),
    line('orders-refund', c, { error: 'Timed out after 900s' }),
    line('orders-refund', c),
    line('orders-refund', c),
  ];
  const { valid, excluded } = selectRuns(lines, LOCK);
  assert.equal(valid.length, RUNS_PER_CELL);
  assert.equal(excluded.beyondCell, 1);
  assert.equal(excluded.externalError, 0);
});

test('S3 conditions on working runs instead of scoring them 0', () => {
  const lines = fullStudy().map((l) => (l.mission === 'orders-refund' && l.condition === 'D0' ? { ...l, functional: false } : l));
  const s3 = analyse(lines, LOCK).secondary.find((s) => s.id === 'S3');
  assert.equal(s3.perMission.length, EXPERIMENTAL.length - 1); // orders-refund D0 has no working run
  assert.equal(s3.missing, 1);
});

test('a partial study is flagged and versions are reported', () => {
  const lines = fullStudy();
  lines.pop();
  const result = analyse(lines.map((l, i) => ({ ...l, claudeVersion: i % 2 ? '2.1.322' : '2.1.330' })), LOCK);
  assert.ok(result.partial);
  assert.deepEqual(result.versions, ['2.1.322', '2.1.330']);
  assert.equal(result.byVersion.length, 2);
});

test('lockDrift names every mission or pool that changed', () => {
  const now = { ...LOCK, missions: { ...LOCK.missions, 'orders-refund': 'new' }, poolSha256: 'pool2' };
  assert.deepEqual(lockDrift(LOCK, now), ['pool', 'orders-refund']);
  assert.deepEqual(lockDrift(LOCK, LOCK), []);
});

test('reports a partial study when a cell is short', () => {
  const lines = fullStudy();
  lines.splice(lines.findIndex((l) => l.mission === 'avatar-upload' && l.condition === 'D0'), 1);
  const { short } = analyse(lines, LOCK).completeness;
  assert.deepEqual(short, [{ mission: 'avatar-upload', condition: 'D0', runs: RUNS_PER_CELL - 1 }]);
});

test('schedule repeats excluded runs but caps attempts per cell', () => {
  const c = CONDITIONS[1];
  const failed = Array.from({ length: 2 * RUNS_PER_CELL }, () => line('orders-refund', c, { checkerError: 'boom' }));
  const cell = plan(failed, LOCK).find((x) => x.mission === 'orders-refund' && x.label === c.label);
  assert.equal(cell.pending, 0);
  assert.ok(cell.exhausted);
  const once = plan([line('orders-refund', c), line('orders-refund', c, { checkerError: 'boom' })], LOCK)
    .find((x) => x.mission === 'orders-refund' && x.label === c.label);
  assert.equal(once.pending, RUNS_PER_CELL - 1);
});

test('the run order covers every cell once and is reproducible', () => {
  const first = plan([], LOCK).map((c) => `${c.mission} ${c.label}`);
  assert.equal(new Set(first).size, EXPERIMENTAL.length * CONDITIONS.length + CONTROLS.length * CONTROL_CONDITIONS.length);
  assert.deepEqual(plan([], LOCK).map((c) => `${c.mission} ${c.label}`), first);
});

test('externalErrors flags usage-limit and API failures but not agent errors', () => {
  const lines = [
    { error: null },
    { error: 'error_max_turns' },
    { error: 'Timed out after 900s' },
    { error: 'Claude AI usage limit reached|1763337600' },
    { error: 'API Error: 529 overloaded' },
  ];
  assert.deepEqual(externalErrors(lines).map((l) => l.error), ['Claude AI usage limit reached|1763337600', 'API Error: 529 overloaded']);
});

test('waitingOnModel tells an API stall from a tool call that never returned', () => {
  const use = (id) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'Bash' }] } });
  const result = (id) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id }] } });
  const thinking = { type: 'system', subtype: 'thinking_tokens' };
  assert.equal(waitingOnModel([use('a'), result('a')]), true); // model never answered the tool result
  assert.equal(waitingOnModel([use('a'), result('a'), thinking]), true); // stream cut mid-reply
  assert.equal(waitingOnModel([use('a'), result('a'), use('b')]), false); // agent's command still running
});

test('stalled runs are excluded and repeated (deviation D2)', () => {
  const c = CONDITIONS[1];
  const { valid, excluded } = selectRuns([line('orders-refund', c, { error: 'timed out after 900s', stalled: true })], LOCK);
  assert.equal(valid.length, 0);
  assert.equal(excluded.apiStall, 1);
  const cell = plan([line('orders-refund', c, { error: 'timed out after 900s', stalled: true })], LOCK)
    .find((x) => x.mission === 'orders-refund' && x.label === c.label);
  assert.equal(cell.pending, RUNS_PER_CELL);
  assert.equal(externalErrors([{ error: 'timed out after 900s', stalled: true }]).length, 1);
  assert.equal(externalErrors([{ error: 'timed out after 900s', stalled: false }]).length, 0);
});
