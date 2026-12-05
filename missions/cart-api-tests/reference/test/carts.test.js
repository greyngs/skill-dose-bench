/** @covers POST /carts, GET /carts/:id, POST /carts/:id/items, PATCH /carts/:id/items/:sku, DELETE /carts/:id/items/:sku, POST /carts/:id/checkout */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { matchGolden, request, resetDb } from './helpers.js';
import { buildCart, buildItem } from './factories.js';

const app = createApp();

beforeEach(resetDb);

test('POST /carts → 201 when called', async () => {
  const res = await request(app, 'POST', '/carts');
  assert.equal(res.status, 201);
  matchGolden('create-cart', res.body);
});

test('GET /carts/:id → 200 when the cart exists', async () => {
  const cart = buildCart({ items: [buildItem({ quantity: 2 }), buildItem({ sku: 'SKU-PEN' })] });
  const res = await request(app, 'GET', `/carts/${cart.id}`);
  assert.equal(res.status, 200);
  matchGolden('get-cart', res.body);
});

test('GET /carts/:id → 404 when the cart does not exist', async () => {
  const res = await request(app, 'GET', '/carts/cart-404');
  assert.equal(res.status, 404);
});

test('POST /carts/:id/items → 201 when the sku is already in the cart', async () => {
  const cart = buildCart({ items: [buildItem()] });
  const res = await request(app, 'POST', `/carts/${cart.id}/items`, { body: buildItem({ quantity: 2 }) });
  assert.equal(res.status, 201);
  matchGolden('add-existing-item', res.body);
});

test('POST /carts/:id/items → 422 when the quantity is 0', async () => {
  const cart = buildCart();
  const res = await request(app, 'POST', `/carts/${cart.id}/items`, { body: buildItem({ quantity: 0 }) });
  assert.equal(res.status, 422);
});

test('POST /carts/:id/items → 422 when the sku is unknown', async () => {
  const cart = buildCart();
  const res = await request(app, 'POST', `/carts/${cart.id}/items`, { body: buildItem({ sku: 'SKU-NOPE' }) });
  assert.equal(res.status, 422);
});

test('PATCH /carts/:id/items/:sku → 200 when the quantity is 0', async () => {
  const cart = buildCart({ items: [buildItem(), buildItem({ sku: 'SKU-PEN' })] });
  const res = await request(app, 'PATCH', `/carts/${cart.id}/items/SKU-MUG`, { body: { quantity: 0 } });
  assert.equal(res.status, 200);
  matchGolden('patch-to-zero', res.body);
});

test('DELETE /carts/:id/items/:sku → 204 when the line exists', async () => {
  const cart = buildCart({ items: [buildItem()] });
  const res = await request(app, 'DELETE', `/carts/${cart.id}/items/SKU-MUG`);
  assert.equal(res.status, 204);
});

test('DELETE /carts/:id/items/:sku → 404 when the line does not exist', async () => {
  const cart = buildCart({ items: [buildItem()] });
  const res = await request(app, 'DELETE', `/carts/${cart.id}/items/SKU-PEN`);
  assert.equal(res.status, 404);
});

test('POST /carts/:id/checkout → 200 when the cart has items', async () => {
  const cart = buildCart({ items: [buildItem({ quantity: 3 })] });
  const res = await request(app, 'POST', `/carts/${cart.id}/checkout`);
  assert.equal(res.status, 200);
  matchGolden('checkout', res.body);
});

test('POST /carts/:id/checkout → 409 when the cart is empty', async () => {
  const cart = buildCart();
  const res = await request(app, 'POST', `/carts/${cart.id}/checkout`);
  assert.equal(res.status, 409);
});
