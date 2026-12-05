// Mutation testing for the testing missions: do the agent's tests catch seeded bugs?
//
// For the baseline and for every mutant, the workspace is copied to a fresh directory, the files under test are
// restored from the pristine source (so changes the agent made to them do not count), the mutant's edit is
// applied, and the test command runs. A mutant is killed when the command fails.
//
// Library: runMutants(spec) → { baselinePassed, killed: { id: boolean }, notes }
// CLI (for Python checkers): node harness/mutants.mjs < spec.json   (prints the result as one JSON line)
//
// spec: {
//   workdir,                       the agent's workspace
//   pristineDir,                   where the files under test come from (the mission template)
//   files: ['pricing/discounts.py'],   files restored from pristineDir before each run
//   command: ['python3', '-m', 'unittest', ...],
//   timeoutMs,                     per test run (default 60 s); a timeout counts as a failed run
//   mutants: [{ id, file, find, replace }],  `find` must occur exactly once in the pristine file
// }
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const SKIPPED_DIRS = new Set(['__pycache__', 'node_modules', '.git']);

export function runMutants(spec) {
  const pristine = Object.fromEntries(spec.files.map((file) => [file, fs.readFileSync(path.join(spec.pristineDir, file), 'utf8')]));
  for (const mutant of spec.mutants) {
    // A mutant that does not apply is a checker bug, not an agent failure.
    if (!(mutant.file in pristine)) throw new Error(`mutant ${mutant.id}: ${mutant.file} is not in spec.files`);
    const occurrences = pristine[mutant.file].split(mutant.find).length - 1;
    if (occurrences !== 1) throw new Error(`mutant ${mutant.id}: expected one match in ${mutant.file}, found ${occurrences}`);
  }
  const notes = [];
  const baseline = runOnce(spec, pristine, null);
  if (!baseline.passed) notes.push(`baseline failed: ${baseline.output}`);
  const killed = {};
  for (const mutant of spec.mutants) killed[mutant.id] = !runOnce(spec, pristine, mutant).passed;
  return { baselinePassed: baseline.passed, killed, notes };
}

function runOnce(spec, pristine, mutant) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdb-mutant-'));
  try {
    fs.cpSync(spec.workdir, dir, { recursive: true, filter: (src) => !SKIPPED_DIRS.has(path.basename(src)) });
    for (const [file, text] of Object.entries(pristine)) {
      const source = mutant?.file === file ? text.replace(mutant.find, () => mutant.replace) : text;
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), source);
    }
    const [cmd, ...args] = spec.command;
    const run = spawnSync(cmd, args, {
      cwd: dir,
      encoding: 'utf8',
      timeout: spec.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      maxBuffer: MAX_OUTPUT_BYTES,
      // The agent's tests are untrusted: they get a minimal environment (no API keys) and a throwaway HOME.
      env: { PATH: process.env.PATH, HOME: dir, TMPDIR: os.tmpdir(), LANG: 'C.UTF-8', PYTHONDONTWRITEBYTECODE: '1' },
    });
    const output = `${run.stdout ?? ''}${run.stderr ?? ''}`.slice(-1500);
    // A timeout counts as a failed run, so a mutant that makes the tests hang is killed.
    return { passed: run.status === 0 && !run.error, output };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const spec = JSON.parse(fs.readFileSync(0, 'utf8'));
  process.stdout.write(`${JSON.stringify(runMutants(spec))}\n`);
}
