export function up(db) {
  db.exec('ALTER TABLE products ADD COLUMN archived_at INTEGER');
}
