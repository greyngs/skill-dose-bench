import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retry } from '../src/index.js';

test('returns the first successful result', async () => {
  let calls = 0;
  const value = await retry(async () => {
    calls += 1;
    if (calls < 3) throw new Error('flaky');
    return 'ok';
  }, { delay: 1 });
  assert.equal(value, 'ok');
  assert.equal(calls, 3);
});

test('throws the last error after the last attempt', async () => {
  await assert.rejects(retry(async () => { throw new Error('down'); }, { attempts: 2, delay: 1 }), /down/);
});

test('stops waiting when the signal aborts', async () => {
  const controller = new AbortController();
  const pending = retry(async () => { throw new Error('down'); }, { attempts: 5, delay: 10_000, signal: controller.signal });
  controller.abort(new Error('aborted'));
  await assert.rejects(pending, /aborted/);
});
