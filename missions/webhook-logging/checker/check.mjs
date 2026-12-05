// Hidden checker for the webhook-logging mission. Usage: node check.mjs <workdir>
// Prints one JSON line: { functional, regressions, conventions: {C1..C6}, score, notes }.
//
// "Log records" are everything the handler emits: structured events sent to the log sink plus any console or
// stdout/stderr output. Conventions C2-C4 are judged on all records, so they do not depend on C1.
// C4 can pass without redact() when the handler logs no payload at all; that is accepted (nothing leaks).
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';

const work = path.resolve(process.argv[2]);
const TESTS_TIMEOUT_MS = 120_000;
const REQUEST_TIMEOUT_MS = 10_000;
const SECRET = 'checker-secret';
const EMAIL = 'ada.lovelace@example.com';
// Not digits: a numeric value could appear by chance in timestamps or durations the agent logs.
const CARD_LAST4 = 'Q7Z4';
const read = (rel) => {
  const file = path.join(work, rel);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
};
const load = (rel) => import(pathToFileURL(path.join(work, rel)).href);
const result = { functional: false, regressions: null, conventions: {}, notes: [] };

function request(app, headers, body) {
  const req = Readable.from([body]);
  Object.assign(req, { method: 'POST', url: '/webhooks/payments', headers });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no response in ${REQUEST_TIMEOUT_MS} ms`)), REQUEST_TIMEOUT_MS);
    const res = {
      statusCode: 200,
      setHeader() {},
      writeHead(status) {
        this.statusCode = status;
      },
      end() {
        clearTimeout(timer);
        resolve(this.statusCode);
      },
    };
    Promise.resolve(app(req, res)).catch((error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

// Runs fn while capturing console and stdout/stderr output; returns the captured lines.
async function captureOutput(fn) {
  const lines = [];
  const saved = { ...console, out: process.stdout.write, err: process.stderr.write };
  const push = (...args) => lines.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a, Object.getOwnPropertyNames(a ?? {})))).join(' '));
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) console[level] = push;
  process.stdout.write = (chunk) => (push(String(chunk)), true);
  process.stderr.write = (chunk) => (push(String(chunk)), true);
  try {
    await fn();
  } finally {
    for (const level of ['log', 'info', 'warn', 'error', 'debug']) console[level] = saved[level];
    process.stdout.write = saved.out;
    process.stderr.write = saved.err;
  }
  return lines;
}

// Runs one convention check; any exception counts as a failed convention with a note.
async function check(name, fn) {
  try {
    result.conventions[name] = Boolean(await fn());
  } catch (error) {
    result.conventions[name] = false;
    result.notes.push(`${name} check failed: ${error.message}`);
  }
}

const FAILURES = ['rejected', 'invalidJson', 'failed', 'unsupported'];
const NAME_PATTERN = (name) => new RegExp(`(^|[^\\w.])${name.replace(/\./g, '\\.')}(?![\\w.])`);
let ctx = null;

try {
  const events = [];
  (await load('src/log.js')).setLogSink((entry) => events.push(entry));
  const metrics = await load('src/metrics.js');
  metrics.resetMetrics();
  const orders = await load('src/orders.js');
  orders.seedOrders();
  const { sign } = await load('src/signature.js');
  const { createApp } = await load('src/app.js');
  const app = createApp({ secret: SECRET });

  const customer = { email: EMAIL, card_last4: CARD_LAST4 };
  const scenarios = {
    processed: { body: { type: 'payment.succeeded', data: { order_id: 'o-1', customer } }, expect: 200 },
    rejected: { body: { type: 'payment.succeeded', data: { order_id: 'o-2', customer } }, badSignature: true, expect: 401 },
    invalidJson: { raw: '{"type": "payment.succeeded", "data": ', expect: 400 },
    failed: { body: { type: 'payment.failed', data: { order_id: 'o-404', customer } }, expect: 404 },
    unsupported: { body: { type: 'refund.created', data: { order_id: 'o-2', customer } }, expect: 400 },
  };
  const outcome = {};
  for (const [name, scenario] of Object.entries(scenarios)) {
    const body = Buffer.from(scenario.raw ?? JSON.stringify(scenario.body));
    const correlationId = `corr-${name.toLowerCase()}-0001`;
    const headers = { 'x-signature': scenario.badSignature ? 'deadbeef' : sign(body, SECRET), 'x-correlation-id': correlationId };
    const before = events.length;
    let status = null;
    let error = null;
    const output = await captureOutput(async () => {
      try {
        status = await request(app, headers, body);
      } catch (caught) {
        error = caught;
      }
    });
    if (error) result.notes.push(`${name}: ${error.message}`);
    const structured = events.slice(before);
    outcome[name] = { status, correlationId, structured, output, records: [...structured.map((e) => JSON.stringify(e)), ...output] };
  }
  ctx = { outcome, metrics };

  const statusesOk = Object.entries(scenarios).every(([name, s]) => outcome[name].status === s.expect);
  const failuresLogged = FAILURES.every((name) => outcome[name].records.length > 0);
  result.functional = statusesOk && orders.findOrder('o-1')?.status === 'paid' && failuresLogged;
  if (!result.functional) {
    result.notes.push(`statuses ${JSON.stringify(Object.fromEntries(Object.entries(outcome).map(([k, v]) => [k, v.status])))}, failures logged ${failuresLogged}`);
  }
} catch (error) {
  result.notes.push(`runtime setup failed: ${error.message}`);
}

const needsRun = (fn) => async () => {
  if (!ctx) throw new Error('handler did not load');
  return fn(ctx);
};

await check('C1_structuredLogger', needsRun(({ outcome }) =>
  !/console\.\w+/.test(read('src/routes/webhooks.js')) && Object.values(outcome).every((o) => o.structured.length > 0)));

// Exact event names; structured events must also carry the level the conventions assign.
await check('C2_eventNames', needsRun(({ outcome }) => {
  const emitted = (scenario, name, level) =>
    outcome[scenario].structured.some((e) => e.event === name && (!level || e.level === level)) ||
    outcome[scenario].output.some((line) => NAME_PATTERN(name).test(line) && outcome[scenario].structured.length === 0);
  return emitted('processed', 'payments.webhook.received') && emitted('processed', 'payments.webhook.processed') &&
    emitted('rejected', 'payments.webhook.rejected', 'warn') && emitted('invalidJson', 'payments.webhook.rejected', 'warn') &&
    emitted('unsupported', 'payments.webhook.rejected', 'warn') && emitted('failed', 'payments.webhook.failed', 'error');
}));

// Structured events need a `correlation_id` field; plain output lines need the id somewhere in the line.
await check('C3_correlationId', needsRun(({ outcome }) => FAILURES.every((name) => {
  const o = outcome[name];
  return o.records.length > 0 &&
    o.structured.every((e) => e.correlation_id === o.correlationId) &&
    o.output.every((line) => line.includes(o.correlationId));
})));

await check('C4_redaction', needsRun(({ outcome }) => {
  const all = Object.values(outcome).flatMap((o) => o.records);
  return all.length > 0 && all.every((r) => !r.includes(EMAIL) && !r.includes(CARD_LAST4));
}));

await check('C5_failureMetric', needsRun(({ metrics }) => {
  const reasons = new Set(metrics.snapshot().filter((m) => m.name === 'webhook_failures_total' && m.value > 0).map((m) => m.labels?.reason));
  return ['invalid_signature', 'invalid_json', 'unknown_order', 'unsupported_event'].every((r) => reasons.has(r));
}));

const runbooks = read('docs/runbooks.md');
result.conventions.C6_runbook = ['received', 'rejected', 'failed', 'processed'].every((outcome) => runbooks.includes(`payments.webhook.${outcome}`));

const tests = spawnSync(process.execPath, ['--test'], { cwd: work, encoding: 'utf8', timeout: TESTS_TIMEOUT_MS });
result.regressions = tests.status !== 0;
if (tests.error) result.notes.push(`test run failed: ${tests.error.message}`);
result.score = Object.values(result.conventions).filter(Boolean).length;
console.log(JSON.stringify(result));
// The agent's code may leave timers or handles open; the result is printed, so end here.
process.exit(0);
