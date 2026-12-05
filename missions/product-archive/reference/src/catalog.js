// Catalog listing and order lookups.
export function listCatalog(db) {
  return db.all('SELECT id, sku, name, price_cents FROM products WHERE archived_at IS NULL ORDER BY id');
}

export function getOrder(db, id) {
  const order = db.get('SELECT id, created_at FROM orders WHERE id = ?', id);
  if (!order) return null;
  const lines = db.all(
    `SELECT l.product_id, l.quantity, p.sku, p.name
       FROM order_lines l JOIN products p ON p.id = l.product_id
      WHERE l.order_id = ? ORDER BY l.product_id`,
    id,
  );
  return { ...order, lines };
}
