export function up(db) {
  db.exec(`CREATE TABLE backfill_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    rows_affected INTEGER NOT NULL,
    finished_at INTEGER NOT NULL
  )`);
}
