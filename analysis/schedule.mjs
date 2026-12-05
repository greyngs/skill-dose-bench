// Runs study 1 cell by cell in the pre-registered random order, resuming from what results.jsonl already holds.
//
// Usage: node analysis/schedule.mjs <command> [options]
//   order               print every cell in run order (seeded shuffle)
//   status              valid runs per cell and what is left
//   run [--cells N]     run the next N pending cells (default 1) with run.mjs --tag study-1; stops at the
//       [--dry-run]     first failure (for example, quota exhausted) so the next call resumes there
//   lock [--force]      write preregistration/study-1.lock.json with the current mission and pool hashes
//
// A cell is pending while it has fewer than RUNS_PER_CELL valid runs. Excluded runs (checker error, outside
// reads) are repeated, but a cell never gets more than 2 × RUNS_PER_CELL attempts: the pre-registration repeats
// each excluded run once. `run` stops at the first failure outside the agent (no eval output, a partial eval, or a
// run with an external error such as a usage limit), so waiting out a limit costs one cell's attempts at most.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, shuffle } from '../harness/lib.mjs';
import { selectRuns } from './confirmatory.mjs';
import { conditionLabel } from './labels.mjs';
import { AGENT_ERROR, LOCK_FILE, ORDER_SEED, RUNS_PER_CELL, TAG, cells, currentLock, readLock, runArgs } from './study1.mjs';

const MAX_ATTEMPTS = 2 * RUNS_PER_CELL;
const RESULTS = path.join(ROOT, 'results', 'results.jsonl');

export const runOrder = () => shuffle(cells(), ORDER_SEED);

const key = (mission, label) => `${mission}\u0000${label}`;

// Differences between a frozen lock and the repository as it is now.
export function lockDrift(frozen, now) {
  const drift = [];
  if (frozen.tag !== now.tag) drift.push(`tag ${frozen.tag}`);
  if (frozen.poolSha256 !== now.poolSha256) drift.push('pool');
  for (const [mission, sha] of Object.entries(now.missions)) if (frozen.missions?.[mission] !== sha) drift.push(mission);
  return drift;
}

// Pending runs per cell, from the study's result lines.
export function plan(lines, lock) {
  const tagged = lines.filter((l) => l.tag === lock.tag);
  const { valid } = selectRuns(tagged, lock);
  const count = (list) => list.reduce((m, l) => m.set(key(l.mission, conditionLabel(l)), (m.get(key(l.mission, conditionLabel(l))) ?? 0) + 1), new Map());
  const validCount = count(valid);
  const attempts = count(tagged);
  return runOrder().map((cell, index) => {
    const done = validCount.get(key(cell.mission, cell.label)) ?? 0;
    const tried = attempts.get(key(cell.mission, cell.label)) ?? 0;
    const pending = Math.max(0, Math.min(RUNS_PER_CELL - done, MAX_ATTEMPTS - tried));
    return { index, ...cell, done, tried, pending, exhausted: done < RUNS_PER_CELL && pending === 0 };
  });
}

// Result lines whose run failed for a reason outside the agent (API error, usage limit). They are excluded from the
// analysis, and they mean the next cell would most likely fail the same way.
export const externalErrors = (lines) => lines.filter((l) => l.stalled || (l.error && !AGENT_ERROR.test(String(l.error))));

function readLines() {
  if (!fs.existsSync(RESULTS)) return [];
  return fs.readFileSync(RESULTS, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { cells: { type: 'string', default: '1' }, 'dry-run': { type: 'boolean', default: false }, force: { type: 'boolean', default: false } },
  });
  const [command] = positionals;
  const lock = readLock() ?? currentLock();
  if (command === 'order') {
    for (const [i, c] of runOrder().entries()) console.log(`${String(i + 1).padStart(3)}  ${c.mission.padEnd(20)} ${c.label}`);
    return 0;
  }
  if (command === 'lock') {
    if (fs.existsSync(LOCK_FILE) && !values.force) {
      console.error(`${path.relative(ROOT, LOCK_FILE)} exists; pass --force to overwrite it`);
      return 2;
    }
    fs.writeFileSync(LOCK_FILE, `${JSON.stringify(currentLock(), null, 2)}\n`);
    console.log(`wrote ${path.relative(ROOT, LOCK_FILE)}`);
    return 0;
  }
  const cellsPlan = plan(readLines(), lock);
  const pending = cellsPlan.filter((c) => c.pending > 0);
  if (command === 'status') {
    if (!readLock()) console.log('note: not frozen (no lock file); using current hashes');
    const runsLeft = pending.reduce((sum, c) => sum + c.pending, 0);
    console.log(`cells: ${cellsPlan.length}, complete: ${cellsPlan.filter((c) => c.done >= RUNS_PER_CELL).length}, pending: ${pending.length} (${runsLeft} runs)`);
    for (const c of cellsPlan.filter((x) => x.exhausted)) console.log(`exhausted: ${c.mission} ${c.label} (${c.done} valid of ${c.tried} attempts)`);
    for (const c of pending.slice(0, 10)) console.log(`next: ${c.mission} ${c.label} × ${c.pending}`);
    return 0;
  }
  if (command === 'run') {
    const frozen = readLock();
    if (!frozen && !values['dry-run']) {
      console.error('the study is not frozen: run `node analysis/schedule.mjs lock` first');
      return 2;
    }
    // Runs only count if missions and pool still match the lock; refuse to spend quota on runs that would be excluded.
    const drift = frozen ? lockDrift(frozen, currentLock()) : [];
    if (drift.length) {
      console.error(`${values['dry-run'] ? 'warning' : 'refusing to run'}: the lock does not match the repository (${drift.join(', ')})`);
      if (!values['dry-run']) return 2;
    }
    for (const cell of pending.slice(0, Number(values.cells))) {
      const args = [path.join(ROOT, 'harness', 'run.mjs'), cell.mission, ...runArgs(cell), '--runs', String(cell.pending), '--tag', TAG];
      console.log(`[${cell.index + 1}] node harness/run.mjs ${args.slice(1).join(' ')}`);
      if (values['dry-run']) continue;
      const before = readLines().length;
      const run = spawnSync(process.execPath, args, { stdio: 'inherit' });
      if (run.status !== 0) {
        console.error(`stopped: run.mjs exited with ${run.status}`);
        return 1;
      }
      // An eval can finish normally while its runs failed (for example, usage limit reached). Stop at once so a
      // limit spends the attempts of one cell at most; the next `run` resumes from here.
      const failed = externalErrors(readLines().slice(before));
      if (failed.length) {
        console.error(`stopped: ${failed.length} run(s) failed outside the agent (${String(failed[0].error).slice(0, 120)}); resume later`);
        return 1;
      }
    }
    return 0;
  }
  console.error('usage: node analysis/schedule.mjs <order|status|run|lock> [--cells N] [--dry-run] [--force]');
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) process.exit(main());
