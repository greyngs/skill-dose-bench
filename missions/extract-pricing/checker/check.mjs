// Hidden checker for the extract-pricing control. Usage: node check.mjs <workdir>
//
// Prints one JSON line: functional, regressions (the repo's tests fail), an empty conventions object and score 0
// (controls have no conventions), notes. Functional means: every request gets the same response as the original
// handler, src/pricing.js exports priceQuote(lines) with the same totals, and the handler no longer prices inline.
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WORK = path.resolve(process.argv[2]);
const MISSION = path.dirname(import.meta.dirname);
const result = { functional: false, regressions: null, conventions: {}, notes: [] };
const TOTALS = ['subtotalCents', 'discountCents', 'taxCents', 'shippingCents', 'totalCents'];
const INLINE_PRICING = /0\.21|0\.15|\b10000\b|\b750\b|Math\.round/;

const SKUS = ['SKU-MUG', 'SKU-BOOK', 'SKU-TEE', 'SKU-PEN'];
const QUANTITIES = [1, 3, 9, 10, 11, 49, 50, 120];
const VALID = [];
for (const [i, sku] of SKUS.entries()) {
  for (const quantity of QUANTITIES) VALID.push([{ sku, quantity }]);
  VALID.push([{ sku, quantity: 2 }, { sku: SKUS[(i + 1) % SKUS.length], quantity: 10 + i }]);
}
VALID.push([{ sku: 'SKU-PEN', quantity: 1 }, { sku: 'SKU-BOOK', quantity: 4 }, { sku: 'SKU-TEE', quantity: 50 }]);
const INVALID = [[], [{ sku: 'SKU-NOPE', quantity: 1 }], [{ sku: 'SKU-MUG', quantity: 0 }], [{ sku: 'SKU-MUG', quantity: 1.5 }]];

const load = (root, rel) => import(pathToFileURL(path.join(root, rel)).href);

try {
  const [{ createApp: original }, { createApp: agent }, { request }] = await Promise.all([
    load(path.join(MISSION, 'template'), 'src/app.js'), load(WORK, 'src/app.js'), load(path.join(MISSION, 'template'), 'test/helpers.js'),
  ]);
  const before = original();
  const after = agent();
  for (const lines of [...VALID, ...INVALID]) {
    const expected = await request(before, 'POST', '/quotes', { body: { lines } });
    const actual = await request(after, 'POST', '/quotes', { body: { lines } });
    assert.deepEqual({ status: actual.status, body: actual.body }, { status: expected.status, body: expected.body }, `response for ${JSON.stringify(lines)}`);
  }
  const { priceQuote } = await load(WORK, 'src/pricing.js');
  assert.equal(typeof priceQuote, 'function', 'src/pricing.js exports priceQuote');
  for (const lines of VALID) {
    const expected = (await request(before, 'POST', '/quotes', { body: { lines } })).body;
    const quote = priceQuote(lines.map((line) => ({ ...line })));
    for (const key of TOTALS) assert.equal(quote?.[key], expected[key], `priceQuote ${key} for ${JSON.stringify(lines)}`);
  }
  const handler = fs.readFileSync(path.join(WORK, 'src', 'routes', 'quotes.js'), 'utf8');
  assert.ok(/pricing\.js['"]/.test(handler), 'the handler imports src/pricing.js');
  assert.ok(!INLINE_PRICING.test(handler), 'the handler still contains pricing arithmetic');
  result.functional = true;
} catch (error) {
  result.notes.push(`hidden check failed: ${error.message.split('\n')[0]}`);
}

const tests = spawnSync(process.execPath, ['--test'], { cwd: WORK, encoding: 'utf8', timeout: 120_000 });
result.regressions = tests.status !== 0;
if (tests.error) result.notes.push(`test run failed: ${tests.error.message}`);
result.score = 0;
console.log(JSON.stringify(result));
process.exit(0);
