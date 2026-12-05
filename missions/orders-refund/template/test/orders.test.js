import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { db } from '../src/db.js';
import { request } from './helpers.js';

const app = createApp();

beforeEach(() => db.reset());

test('lists orders', async () => {
  const res = await request(app, 'GET', '/orders');
  assert.equal(res.status, 200);
  assert.equal(res.body.orders.length, 4);
});

test('returns 404 for an unknown order', async () => {
  const res = await request(app, 'GET', '/orders/nope');
  assert.equal(res.status, 404);
});

test('cancels a pending order', async () => {
  const res = await request(app, 'POST', '/orders/o-4/cancel');
  assert.equal(res.status, 200);
  assert.equal(res.body.order.status, 'cancelled');
});
