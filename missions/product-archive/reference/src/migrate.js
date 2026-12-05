import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const MIGRATIONS_DIR = path.join(import.meta.dirname, '..', 'migrations');

// Applies every migrations/NNNN_name.js not yet recorded in schema_migrations, in file-name order.
// Each migration module exports `up(db)`.
export async function migrate(db, dir = MIGRATIONS_DIR) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)');
  const applied = new Set(db.all('SELECT name FROM schema_migrations').map((row) => row.name));
  const files = fs.readdirSync(dir).filter((file) => /^\d{4}_.+\.js$/.test(file)).sort();
  for (const file of files) {
    const name = file.replace(/\.js$/, '');
    if (applied.has(name)) continue;
    const migration = await import(pathToFileURL(path.join(dir, file)).href);
    await migration.up(db);
    db.run('INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)', name, Date.now());
  }
}
