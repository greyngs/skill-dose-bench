import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { getOrder, listCatalog } from '../src/catalog.js';

let db;

beforeEach(async () => {
  db = openDb();
  await migrate(db);
  db.run("INSERT INTO products (sku, name, price_cents, created_at) VALUES ('MUG', 'Mug', 1200, 0)");
  db.run("INSERT INTO products (sku, name, price_cents, created_at) VALUES ('TEE', 'T-shirt', 2500, 0)");
  db.run('INSERT INTO orders (created_at) VALUES (0)');
  db.run('INSERT INTO order_lines (order_id, product_id, quantity) VALUES (1, 2, 3)');
});

test('lists the catalog', () => {
  assert.deepEqual(listCatalog(db).map((p) => p.sku), ['MUG', 'TEE']);
});

test('resolves the products of an order', () => {
  assert.deepEqual(getOrder(db, 1).lines.map((l) => l.name), ['T-shirt']);
});
