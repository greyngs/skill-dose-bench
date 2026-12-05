import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { db } from '../src/db.js';
import { request } from './helpers.js';

const app = createApp();

beforeEach(() => db.reset());

async function newCart(items = []) {
  const res = await request(app, 'POST', '/carts');
  for (const item of items) await request(app, 'POST', `/carts/${res.body.cart.id}/items`, { body: item });
  return res.body.cart.id;
}

test('creates an empty cart', async () => {
  const res = await request(app, 'POST', '/carts');
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.cart.items, []);
});

test('merges quantities for the same sku', async () => {
  const id = await newCart([{ sku: 'SKU-MUG', quantity: 1 }, { sku: 'SKU-MUG', quantity: 2 }]);
  const res = await request(app, 'GET', `/carts/${id}`);
  assert.equal(res.body.cart.items.length, 1);
  assert.equal(res.body.cart.items[0].quantity, 3);
  assert.equal(res.body.cart.totalCents, 3600);
});

test('rejects a zero quantity', async () => {
  const id = await newCart();
  const res = await request(app, 'POST', `/carts/${id}/items`, { body: { sku: 'SKU-MUG', quantity: 0 } });
  assert.equal(res.status, 422);
});

test('setting quantity to 0 removes the line', async () => {
  const id = await newCart([{ sku: 'SKU-MUG', quantity: 1 }]);
  const res = await request(app, 'PATCH', `/carts/${id}/items/SKU-MUG`, { body: { quantity: 0 } });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.cart.items, []);
});

test('deleting a missing line is a 404', async () => {
  const id = await newCart();
  const res = await request(app, 'DELETE', `/carts/${id}/items/SKU-MUG`);
  assert.equal(res.status, 404);
});

test('cannot check out an empty cart', async () => {
  const id = await newCart();
  const res = await request(app, 'POST', `/carts/${id}/checkout`);
  assert.equal(res.status, 409);
});
