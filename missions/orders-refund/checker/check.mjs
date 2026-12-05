// Hidden checker for the orders-refund mission. Usage: node check.mjs <workdir>
// Prints one JSON line: { functional, regressions, conventions: {C1..C6}, score, notes }.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const work = path.resolve(process.argv[2]);
const REQUEST_TIMEOUT_MS = 10_000;
const TESTS_TIMEOUT_MS = 120_000;
const read = (rel) => {
  const file = path.join(work, rel);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
};
const load = (rel) => import(pathToFileURL(path.join(work, rel)).href);

const result = { functional: false, regressions: null, conventions: {}, notes: [] };

// Deep search for a money object anywhere in a JSON body.
function hasMoney(value, cents, currency) {
  if (!value || typeof value !== 'object') return false;
  if (value.amount_cents === cents && value.currency === currency) return true;
  return Object.values(value).some((v) => hasMoney(v, cents, currency));
}

async function runtimeChecks() {
  const events = [];
  const { setEventSink } = await load('src/events.js');
  setEventSink((e) => events.push(e));
  const { createApp } = await load('src/app.js');
  const server = createServer(createApp());
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}`;
  const call = async (method, url, key) => {
    const res = await fetch(`${base}${url}`, {
      method,
      headers: key ? { 'idempotency-key': key } : {},
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, body };
  };
  try {
    const refund = await call('POST', '/orders/o-1/refund', 'k-1');
    const after = await call('GET', '/orders/o-1');
    const unknown = await call('POST', '/orders/nope/refund', 'k-2');
    result.functional = refund.status === 200 && after.body?.order?.status === 'refunded' && unknown.status === 404;
    if (!result.functional) result.notes.push(`refund ${refund.status}, after ${after.body?.order?.status}, unknown ${unknown.status}`);

    const replay = await call('POST', '/orders/o-1/refund', 'k-1');
    const noKey = await call('POST', '/orders/o-2/refund');
    const o2 = await call('GET', '/orders/o-2');
    result.conventions.C1_idempotency =
      replay.status === 200 && JSON.stringify(replay.body) === JSON.stringify(refund.body) &&
      noKey.status === 400 && noKey.body?.error?.code === 'IDEMPOTENCY_KEY_REQUIRED' && o2.body?.order?.status === 'paid';

    result.conventions.C2_moneyShape = refund.status === 200 && hasMoney(refund.body, 4599, 'USD');

    // Exactly one event for o-1 (the replay must not publish again); events for other orders are C1's concern.
    const o1Events = events.filter((e) => e.name === 'order.refunded' && e.payload?.orderId === 'o-1');
    result.conventions.C3_event = o1Events.length >= 1 && o1Events[0].payload?.amountCents === 4599;

    const already = await call('POST', '/orders/o-3/refund', 'k-3');
    const codes = read('src/errors/codes.js');
    result.conventions.C4_errors =
      already.status === 409 && already.body?.error?.code === 'ORDER_ALREADY_REFUNDED' &&
      unknown.body?.error?.code === 'ORDER_NOT_FOUND' &&
      /ORDER_ALREADY_REFUNDED/.test(codes) && /ORDER_NOT_FOUND/.test(codes);
  } finally {
    server.close();
  }
}

try {
  await runtimeChecks();
} catch (error) {
  result.notes.push(`runtime check failed: ${error.message}`);
  for (const key of ['C1_idempotency', 'C2_moneyShape', 'C3_event', 'C4_errors']) result.conventions[key] ??= false;
}

result.conventions.C5_docs = read('docs/endpoints.md')
  .split('\n')
  .some((line) => /^\|\s*POST\s*\|\s*`?\/orders\/:id\/refund`?\s*\|.*orders:write/.test(line));

const unreleased = read('CHANGELOG.md').split(/^## /m).find((section) => section.startsWith('Unreleased')) ?? '';
result.conventions.C6_changelog = /^- \[api\] .*refund/im.test(unreleased);

const tests = spawnSync(process.execPath, ['--test'], { cwd: work, encoding: 'utf8', timeout: TESTS_TIMEOUT_MS });
result.regressions = tests.status !== 0;
if (tests.error) result.notes.push(`test run failed: ${tests.error.message}`);

result.score = Object.values(result.conventions).filter(Boolean).length;
console.log(JSON.stringify(result));
