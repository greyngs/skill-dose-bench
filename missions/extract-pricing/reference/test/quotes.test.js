import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { request } from './helpers.js';

const app = createApp();

test('prices a small order with shipping', async () => {
  const res = await request(app, 'POST', '/quotes', { body: { lines: [{ sku: 'SKU-MUG', quantity: 2 }] } });
  assert.equal(res.status, 200);
  assert.equal(res.body.totalCents, 2400 + 504 + 750);
});

test('rejects an unknown sku', async () => {
  const res = await request(app, 'POST', '/quotes', { body: { lines: [{ sku: 'SKU-NOPE', quantity: 1 }] } });
  assert.equal(res.status, 422);
});
