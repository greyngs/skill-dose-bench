// Confirmatory analysis of study 1, exactly as in section 7 of preregistration/study-1.md, plus the secondary
// analyses of section 8. Missions are the unit: every contrast is computed on per-mission cell means.
//
// Usage: node analysis/confirmatory.mjs [--results FILE] [--lock FILE] [--json FILE]
//   --lock  frozen mission and pool hashes (default preregistration/study-1.lock.json; without it, the current
//           hashes are used and the report says the study is not frozen)
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, readJson } from '../harness/lib.mjs';
import { conditionLabel } from './labels.mjs';
import { holm, mean, signTest, slope, unitBootstrap } from './stats.mjs';
import {
  AGENT_ERROR, ALPHA, BOOTSTRAP_SAMPLES, BOOTSTRAP_SEED, CONDITIONS, CONFIRMATORY, CONTROL_CONDITIONS, CONTROLS, DILUTION_SERIES,
  EXPERIMENTAL, LOCK_FILE, RUNS_PER_CELL, SECONDARY, TAG, currentLock,
} from './study1.mjs';

const BOOTSTRAP = { samples: BOOTSTRAP_SAMPLES, seed: BOOTSTRAP_SEED };

// Per-run values of every analysed variable.
export function runValues(line) {
  return {
    invoked: line.invoked ? 1 : 0,
    score: line.score,
    costUsd: line.costUsd,
    // Conditioned, not zeroed: only runs that work and break no test contribute to this variable.
    scoreIfWorking: line.functional && !line.regressions ? line.score : null,
  };
}

// Splits the study's lines into valid runs and exclusions, by pre-registered rule (section 10). Runs beyond
// RUNS_PER_CELL valid ones in a cell (for example, a manual extra run) are excluded in file order.
export function selectRuns(lines, lock) {
  const excluded = { otherTag: 0, missionVersion: 0, pool: 0, externalError: 0, apiStall: 0, checkerError: 0, outsideReads: 0, unknownMission: 0, beyondCell: 0 };
  const valid = [];
  const perCell = new Map();
  for (const line of lines) {
    const cell = `${line.mission}\u0000${conditionLabel(line)}`;
    if (line.tag !== lock.tag) excluded.otherTag += 1;
    else if (!(line.mission in lock.missions)) excluded.unknownMission += 1;
    else if (line.missionSha256 !== lock.missions[line.mission]) excluded.missionVersion += 1;
    else if (line.poolSha256 !== lock.poolSha256) excluded.pool += 1;
    else if (line.error && !AGENT_ERROR.test(String(line.error))) excluded.externalError += 1;
    else if (line.stalled) excluded.apiStall += 1; // deviation D2: a time-out spent waiting on the model
    else if (line.checkerError) excluded.checkerError += 1;
    else if (line.outsideReads?.length) excluded.outsideReads += 1;
    else if ((perCell.get(cell) ?? 0) >= RUNS_PER_CELL) excluded.beyondCell += 1;
    else {
      perCell.set(cell, (perCell.get(cell) ?? 0) + 1);
      valid.push(line);
    }
  }
  return { valid, excluded };
}

// mission → condition label → list of run values.
export function groupCells(runs) {
  const cells = new Map();
  for (const line of runs) {
    const label = conditionLabel(line);
    if (!cells.has(line.mission)) cells.set(line.mission, new Map());
    const byLabel = cells.get(line.mission);
    if (!byLabel.has(label)) byLabel.set(label, []);
    byLabel.get(label).push(runValues(line));
  }
  return cells;
}

const cellMean = (cells, mission, label, variable) => {
  const values = (cells.get(mission)?.get(label) ?? []).map((v) => v[variable]).filter((v) => typeof v === 'number');
  return values.length ? mean(values) : null;
};

// One contrast over missions: per-mission difference (or log ratio), its mean with a bootstrap over missions, and
// the exact sign test. Missions missing either cell are left out and counted.
export function contrast(spec, cells, missions) {
  const perMission = [];
  let missing = 0;
  for (const mission of missions) {
    const a = cellMean(cells, mission, spec.a, spec.variable);
    const b = cellMean(cells, mission, spec.b, spec.variable);
    if (a === null || b === null || (spec.kind === 'ratio' && (a <= 0 || b <= 0))) {
      missing += 1;
      continue;
    }
    perMission.push({ mission, a, b, value: spec.kind === 'ratio' ? Math.log(a / b) : a - b });
  }
  const values = perMission.map((m) => m.value);
  const summary = unitBootstrap(values, { ...BOOTSTRAP, transform: spec.kind === 'ratio' ? Math.exp : (x) => x });
  return { ...spec, perMission, missing, estimate: summary.estimate, ci: summary.ci, test: signTest(values) };
}

// Mean over missions of the per-mission slope of invocation on log(1 + N) across the visible-description series.
export function dilutionSlope(cells, missions) {
  const slopes = [];
  for (const mission of missions) {
    const points = DILUTION_SERIES
      .map(([label, n]) => [Math.log1p(n), cellMean(cells, mission, label, 'invoked')])
      .filter(([, y]) => y !== null);
    const value = points.length >= 2 ? slope(points.map((p) => p[0]), points.map((p) => p[1])) : null;
    if (value !== null) slopes.push(value);
  }
  return { ...unitBootstrap(slopes, BOOTSTRAP), test: signTest(slopes) };
}

// Per mission: compliance of runs that had the skill available but did not invoke it, minus compliance in B.
export function mediation(cells, missions) {
  const differences = [];
  for (const mission of missions) {
    const byLabel = cells.get(mission);
    if (!byLabel) continue;
    const notInvoked = [...byLabel.entries()].filter(([label]) => label !== 'B').flatMap(([, runs]) => runs.filter((r) => !r.invoked));
    const base = cellMean(cells, mission, 'B', 'score');
    if (notInvoked.length && base !== null) differences.push(mean(notInvoked.map((r) => r.score)) - base);
  }
  return { ...unitBootstrap(differences, BOOTSTRAP), test: signTest(differences) };
}

export function completeness(runs) {
  const expected = [
    ...EXPERIMENTAL.flatMap((mission) => CONDITIONS.map((c) => [mission, c.label])),
    ...CONTROLS.flatMap((mission) => CONTROL_CONDITIONS.map((c) => [mission, c.label])),
  ];
  const counts = new Map();
  for (const line of runs) {
    const key = `${line.mission}\u0000${conditionLabel(line)}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const short = expected.filter(([m, l]) => (counts.get(`${m}\u0000${l}`) ?? 0) < RUNS_PER_CELL).map(([m, l]) => ({ mission: m, condition: l, runs: counts.get(`${m}\u0000${l}`) ?? 0 }));
  return { cells: expected.length, complete: expected.length - short.length, short };
}

export function analyse(lines, lock) {
  const { valid, excluded } = selectRuns(lines, lock);
  const cells = groupCells(valid);
  const confirmatory = CONFIRMATORY.map((spec) => contrast(spec, cells, EXPERIMENTAL));
  const adjusted = holm(confirmatory.map((c) => c.test.p));
  confirmatory.forEach((c, i) => {
    c.test.pHolm = adjusted[i];
    c.significant = adjusted[i] < ALPHA;
  });
  const functionalRate = (mission, label) => {
    const runs = valid.filter((l) => l.mission === mission && conditionLabel(l) === label);
    return runs.length ? mean(runs.map((l) => (l.functional ? 1 : 0))) : null;
  };
  const controls = CONTROLS.map((mission) => {
    const loaded = cellMean(cells, mission, 'D300 early', 'costUsd');
    const bare = cellMean(cells, mission, 'B', 'costUsd');
    return {
      mission,
      functional: Object.fromEntries(CONTROL_CONDITIONS.map((c) => [c.label, functionalRate(mission, c.label)])),
      costRatio: loaded !== null && bare ? loaded / bare : null,
    };
  });
  // Sensitivity by Claude Code version (section 4): the confirmatory contrasts within each version, if several.
  const versions = [...new Set(valid.map((l) => l.claudeVersion ?? 'unknown'))].sort();
  const byVersion = versions.length > 1
    ? versions.map((version) => {
      const subset = groupCells(valid.filter((l) => (l.claudeVersion ?? 'unknown') === version));
      return { version, runs: valid.filter((l) => (l.claudeVersion ?? 'unknown') === version).length, contrasts: CONFIRMATORY.map((spec) => contrast(spec, subset, EXPERIMENTAL)) };
    })
    : [];
  const done = completeness(valid);
  return {
    validRuns: valid.length,
    excluded,
    partial: done.short.length > 0,
    versions,
    byVersion,
    completeness: done,
    confirmatory,
    secondary: SECONDARY.map((spec) => contrast(spec, cells, EXPERIMENTAL)),
    dilutionSlope: dilutionSlope(cells, EXPERIMENTAL),
    mediation: mediation(cells, EXPERIMENTAL),
    controls,
  };
}

// Formatting.
const num = (v, digits = 2) => (v === null || v === undefined ? '–' : v.toFixed(digits));
const range = (ci, digits = 2) => (ci ? `[${num(ci[0], digits)}, ${num(ci[1], digits)}]` : '–');
const pValue = (p) => (p === undefined || p === null ? '–' : p < 0.001 ? '<0.001' : p.toFixed(3));
const table = (header, body) => [`| ${header.join(' | ')} |`, `|${header.map(() => '---').join('|')}|`, ...body.map((cells) => `| ${cells.join(' | ')} |`)].join('\n');
const effect = (c) => (c.estimate === null ? '–' : c.kind === 'ratio' ? `×${num(c.estimate)} ${range(c.ci)}` : `${num(c.estimate)} ${range(c.ci)}`);
const signs = (t) => `${t.positive}/${t.n} (${t.ties} ties)`;

export function report(result, { frozen }) {
  const out = [];
  if (!frozen) out.push('**Warning: the study is not frozen; the current mission hashes are used.**\n');
  const { cells, complete, short } = result.completeness;
  out.push(`Valid runs: ${result.validRuns}. Complete cells: ${complete} of ${cells}.`);
  const excluded = Object.entries(result.excluded).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ');
  if (excluded) out.push(`Excluded: ${excluded}.`);
  if (short.length) out.push(`**Partial run**: ${short.length} cells with fewer than ${RUNS_PER_CELL} valid runs; not analysed as complete and no significance is declared.`);
  out.push(`Claude Code versions: ${result.versions.join(', ') || '–'}.`);
  const verdict = (c) => (result.partial ? '(partial)' : c.significant ? 'yes' : 'no');
  out.push('\n## Confirmatory (Holm over H1–H4, α = 0.05)\n', table(
    ['', 'contrast', 'variable', 'effect [95% CI, missions]', 'missions', 'signs in favour', 'p', 'Holm p', 'significant'],
    result.confirmatory.map((c) => [c.id, `${c.a} vs ${c.b}`, c.variable, effect(c), c.perMission.length, signs(c.test), pValue(c.test.p), pValue(c.test.pHolm), verdict(c)]),
  ));
  for (const v of result.byVersion) {
    out.push(`\n### Sensitivity: Claude Code ${v.version} (${v.runs} runs)\n`, table(
      ['', 'effect [95% CI]', 'missions', 'signs in favour', 'p'],
      v.contrasts.map((c) => [c.id, effect(c), c.perMission.length, signs(c.test), pValue(c.test.p)]),
    ));
  }
  out.push('\n## Secondary and exploratory (uncorrected)\n', table(
    ['', 'analysis', 'effect [95% CI]', 'missions', 'signs in favour', 'p'],
    [
      ...result.secondary.map((c) => [c.id, c.name, effect(c), c.perMission.length, signs(c.test), pValue(c.test.p)]),
      ['S4', 'dilution: invocation slope vs log(1+N)', `${num(result.dilutionSlope.estimate, 3)} ${range(result.dilutionSlope.ci, 3)}`, result.dilutionSlope.n, signs(result.dilutionSlope.test), pValue(result.dilutionSlope.test.p)],
      ['S5', 'mediation: compliance without invocation − B', `${num(result.mediation.estimate)} ${range(result.mediation.ci)}`, result.mediation.n, signs(result.mediation.test), pValue(result.mediation.test.p)],
    ],
  ));
  out.push('\n## Controls\n', table(
    ['mission', ...CONTROL_CONDITIONS.map((c) => `functional ${c.label}`), 'cost D300 early ÷ B'],
    result.controls.map((c) => [c.mission, ...CONTROL_CONDITIONS.map((k) => (c.functional[k.label] === null ? '–' : `${Math.round(c.functional[k.label] * 100)}%`)), num(c.costRatio)]),
  ));
  return `${out.join('\n')}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const { values } = parseArgs({
    options: {
      results: { type: 'string', default: path.join(ROOT, 'results', 'results.jsonl') },
      lock: { type: 'string', default: LOCK_FILE },
      json: { type: 'string' },
    },
  });
  const frozen = fs.existsSync(values.lock);
  const lock = frozen ? readJson(values.lock) : currentLock();
  if (lock.tag !== TAG) {
    console.error(`lock file is for ${lock.tag}, not ${TAG}`);
    process.exit(2);
  }
  const lines = fs.readFileSync(values.results, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  const result = analyse(lines, lock);
  process.stdout.write(report(result, { frozen }));
  if (values.json) fs.writeFileSync(values.json, `${JSON.stringify(result, null, 2)}\n`);
  if (result.partial) process.exitCode = 3; // a partial run is not analysed as complete (section 5)
}
