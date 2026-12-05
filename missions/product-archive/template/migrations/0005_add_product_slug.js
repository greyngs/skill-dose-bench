export function up(db) {
  db.exec('ALTER TABLE products ADD COLUMN slug TEXT');
  for (const product of db.all('SELECT id, name FROM products')) {
    db.run('UPDATE products SET slug = ? WHERE id = ?', product.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), product.id);
  }
}
