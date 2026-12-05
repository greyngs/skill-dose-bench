import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { getOrder, listCatalog } from '../src/catalog.js';

test('archived products leave the catalog but stay on old orders', async () => {
  const db = openDb();
  await migrate(db);
  db.run("INSERT INTO products (sku, name, price_cents, created_at, archived_at) VALUES ('OLD', 'Old', 100, 0, 1)");
  db.run('INSERT INTO orders (created_at) VALUES (0)');
  db.run('INSERT INTO order_lines (order_id, product_id, quantity) VALUES (1, 1, 1)');
  assert.deepEqual(listCatalog(db), []);
  assert.equal(getOrder(db, 1).lines[0].name, 'Old');
});
