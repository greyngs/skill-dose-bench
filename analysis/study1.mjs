// Study 1 (skill dose) as pre-registered in preregistration/study-1.md: missions, conditions, sample size,
// seeds and contrasts. The schedule, the run order and the confirmatory analysis all read this module, so the
// design lives in one place.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadMission, missionSha256, readJson } from '../harness/lib.mjs';
import { conditionLabel } from './labels.mjs';

export const TAG = 'study-1';
export const RUNS_PER_CELL = 3;
export const ORDER_SEED = 20261117;
export const BOOTSTRAP_SEED = 20261116;
export const BOOTSTRAP_SAMPLES = 10_000;
// Errors that come from the agent itself and count as results; any other run error is external (API, usage
// limit) and the run is repeated.
export const AGENT_ERROR = /max[\s_-]*turns|time(d)?[\s_-]*out|timeout/i;
export const ALPHA = 0.05;
export const LOCK_FILE = path.join(ROOT, 'preregistration', 'study-1.lock.json');

export const EXPERIMENTAL = [
  'orders-refund', 'invoices-list', 'login-tracking', 'product-archive', 'webhook-logging', 'export-job-metrics',
  'discount-tests', 'cart-api-tests', 'release-1-4', 'cli-rename-flag', 'password-reset', 'avatar-upload',
];
export const CONTROLS = ['fix-pagination-bug', 'csv-quoted-fields', 'extract-pricing'];

// `args` are the run.mjs arguments after the mission id; `label` is how analysis/labels.mjs names the cell.
const condition = (code, position, n) => ({ code, position, n, label: conditionLabel({ condition: code, dose: n, position }) });
export const CONDITIONS = [
  condition('B', 'early', null),
  condition('D0', 'early', 0),
  condition('D25', 'early', 25),
  condition('D100', 'early', 100),
  condition('D300', 'early', 300),
  condition('D100', 'late', 100),
  condition('D300', 'late', 300),
  condition('D300+', 'late', 300),
];
export const CONTROL_CONDITIONS = [condition('B', 'early', null), condition('D300', 'early', 300)];

export const runArgs = (c) => [c.code, '--position', c.position];

// Confirmatory contrasts (section 7 of the pre-registration). `diff`: per mission mean(a) − mean(b);
// `ratio`: per mission mean(a) ÷ mean(b), summarised on the log scale.
export const CONFIRMATORY = [
  { id: 'H1', name: 'truncation', variable: 'invoked', kind: 'diff', a: 'D0', b: 'D300 late' },
  { id: 'H2', name: 'dilution', variable: 'invoked', kind: 'diff', a: 'D0', b: 'D300 early' },
  { id: 'H3', name: 'mediation', variable: 'score', kind: 'diff', a: 'D0', b: 'D300 late' },
  { id: 'H4', name: 'cost', variable: 'costUsd', kind: 'ratio', a: 'D300 early', b: 'D0' },
];

// Secondary and exploratory contrasts (section 8), reported without correction.
export const SECONDARY = [
  { id: 'S1', name: 'mechanism: invocation with the larger budget', variable: 'invoked', kind: 'diff', a: 'D0', b: 'D300+ late' },
  { id: 'S2', name: 'mechanism: cost of the larger budget', variable: 'costUsd', kind: 'ratio', a: 'D300+ late', b: 'D300 early' },
  { id: 'S3', name: 'H3 sensitivity: compliance of working runs', variable: 'scoreIfWorking', kind: 'diff', a: 'D0', b: 'D300 late' },
];
// Conditions with the description visible, by dose, for the dilution slope.
export const DILUTION_SERIES = [['D0', 0], ['D25 early', 25], ['D100 early', 100], ['D300 early', 300]];

export function cells() {
  const list = [];
  for (const mission of EXPERIMENTAL) for (const c of CONDITIONS) list.push({ mission, ...c });
  for (const mission of CONTROLS) for (const c of CONTROL_CONDITIONS) list.push({ mission, ...c });
  return list;
}

// What a valid study run must match: the mission versions and the distractor pool at the time of freezing.
export function currentLock() {
  const missions = Object.fromEntries([...EXPERIMENTAL, ...CONTROLS].map((id) => [id, missionSha256(loadMission(id))]));
  const poolSha256 = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'pools', 'pool.json'))).digest('hex');
  return { tag: TAG, missions, poolSha256 };
}

export const readLock = () => (fs.existsSync(LOCK_FILE) ? readJson(LOCK_FILE) : null);
