export function up(db) {
  db.exec('ALTER TABLE products ADD COLUMN archived INTEGER NOT NULL DEFAULT 0');
  const cutoff = Date.now() - 365 * 24 * 60 * 60 * 1000;
  db.run(
    `UPDATE products SET archived = 1
      WHERE id NOT IN (SELECT l.product_id FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE o.created_at >= ?)`,
    cutoff,
  );
}
