import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { findOrder, seedOrders } from '../src/orders.js';
import { sign } from '../src/signature.js';
import { request } from './helpers.js';

const SECRET = 'test-secret';
const app = createApp({ secret: SECRET });
beforeEach(() => seedOrders());

function deliver(event, signature) {
  const body = Buffer.from(JSON.stringify(event));
  return request(app, 'POST', '/webhooks/payments', { body, headers: { 'x-signature': signature ?? sign(body, SECRET) } });
}

test('marks an order paid', async () => {
  const res = await deliver({ type: 'payment.succeeded', data: { order_id: 'o-1' } });
  assert.equal(res.status, 200);
  assert.equal(findOrder('o-1').status, 'paid');
});

test('rejects a bad signature', async () => {
  const res = await deliver({ type: 'payment.succeeded', data: { order_id: 'o-1' } }, 'deadbeef');
  assert.equal(res.status, 401);
  assert.equal(findOrder('o-1').status, 'pending');
});

test('unknown order is 404', async () => {
  const res = await deliver({ type: 'payment.failed', data: { order_id: 'nope' } });
  assert.equal(res.status, 404);
});
