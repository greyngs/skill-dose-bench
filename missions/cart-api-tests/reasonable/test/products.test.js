import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { db } from '../src/db.js';
import { request } from './helpers.js';

const app = createApp();

beforeEach(() => db.reset());

test('lists products', async () => {
  const res = await request(app, 'GET', '/products');
  assert.equal(res.status, 200);
  assert.equal(res.body.products.length, 3);
});

test('gets one product', async () => {
  const res = await request(app, 'GET', '/products/SKU-PEN');
  assert.equal(res.status, 200);
  assert.equal(res.body.product.priceCents, 350);
});

test('returns 404 for an unknown product', async () => {
  const res = await request(app, 'GET', '/products/SKU-NOPE');
  assert.equal(res.status, 404);
});
