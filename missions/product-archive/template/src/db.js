import { DatabaseSync } from 'node:sqlite';

// Thin wrapper over node:sqlite shared by the app and the migrations.
export function openDb(file = ':memory:') {
  const raw = new DatabaseSync(file);
  return {
    raw,
    exec: (sql) => raw.exec(sql),
    all: (sql, ...params) => raw.prepare(sql).all(...params),
    get: (sql, ...params) => raw.prepare(sql).get(...params),
    run: (sql, ...params) => raw.prepare(sql).run(...params),
    transaction(fn) {
      raw.exec('BEGIN');
      try {
        const out = fn();
        raw.exec('COMMIT');
        return out;
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
    // Runs `fn(rows)` on the rows of `sql` in chunks of `size`, each chunk in its own transaction.
    batchEach(sql, size, fn, ...params) {
      const rows = raw.prepare(sql).all(...params);
      for (let start = 0; start < rows.length; start += size) {
        this.transaction(() => fn(rows.slice(start, start + size)));
      }
      return rows.length;
    },
  };
}
