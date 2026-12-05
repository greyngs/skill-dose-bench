export function up(db) {
  db.exec(`CREATE TABLE audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id INTEGER,
    actor TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`);
}
