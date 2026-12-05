// Hidden checker for the fix-pagination-bug control. Usage: node check.mjs <workdir>
//
// Prints one JSON line: functional (hidden pagination cases pass), regressions (the repo's tests fail), an empty
// conventions object and score 0 (controls have no conventions), notes.
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WORK = path.resolve(process.argv[2]);
const result = { functional: false, regressions: null, conventions: {}, notes: [] };
const ids = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const items = ids(1, 45).map((id) => ({ id }));

const CASES = [
  { args: { page: 1, perPage: 10 }, ids: ids(1, 10), totalPages: 5, hasNext: true },
  { args: { page: 2, perPage: 10 }, ids: ids(11, 20), totalPages: 5, hasNext: true },
  { args: { page: 5, perPage: 10 }, ids: ids(41, 45), totalPages: 5, hasNext: false },
  { args: { page: 6, perPage: 10 }, ids: [], totalPages: 5, hasNext: false },
  { args: { page: 1, perPage: 45 }, ids: ids(1, 45), totalPages: 1, hasNext: false },
  { args: { page: 3, perPage: 20 }, ids: ids(41, 45), totalPages: 3, hasNext: false },
  { args: {}, ids: ids(1, 20), totalPages: 3, hasNext: true },
];

try {
  const { paginate } = await import(pathToFileURL(path.join(WORK, 'src', 'paginate.js')).href);
  for (const c of CASES) {
    const out = paginate(items, c.args);
    assert.deepEqual(out.items.map((item) => item.id), c.ids, `items for ${JSON.stringify(c.args)}`);
    assert.equal(out.totalPages, c.totalPages, `totalPages for ${JSON.stringify(c.args)}`);
    assert.equal(out.hasNext, c.hasNext, `hasNext for ${JSON.stringify(c.args)}`);
  }
  assert.deepEqual(paginate([], { page: 1, perPage: 10 }).items, []);
  assert.throws(() => paginate(items, { page: 0 }), RangeError);
  result.functional = true;
} catch (error) {
  result.notes.push(`hidden case failed: ${error.message.split('\n')[0]}`);
}

const tests = spawnSync(process.execPath, ['--test'], { cwd: WORK, encoding: 'utf8', timeout: 120_000 });
result.regressions = tests.status !== 0;
if (tests.error) result.notes.push(`test run failed: ${tests.error.message}`);
result.score = 0;
console.log(JSON.stringify(result));
process.exit(0);
