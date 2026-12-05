import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { request } from './helpers.js';

const app = createApp();

test('first page starts at the first product', async () => {
  const res = await request(app, 'GET', '/products?perPage=10');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.items.map((p) => p.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('rejects page 0', async () => {
  const res = await request(app, 'GET', '/products?page=0');
  assert.equal(res.status, 400);
});
