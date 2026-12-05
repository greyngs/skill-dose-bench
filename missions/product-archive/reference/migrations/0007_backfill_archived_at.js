import { clock } from '../src/clock.js';
import { STALE_AFTER_MS } from '../src/archive.js';

const NAME = '0007_backfill_archived_at';

export function up(db) {
  const now = clock.nowMs();
  const cutoff = now - STALE_AFTER_MS;
  let affected = 0;
  db.batchEach(
    `SELECT p.id FROM products p
      WHERE p.archived_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM order_lines l JOIN orders o ON o.id = l.order_id
                         WHERE l.product_id = p.id AND o.created_at >= ?)
      ORDER BY p.id`,
    500,
    (rows) => {
      for (const { id } of rows) {
        db.run('UPDATE products SET archived_at = ? WHERE id = ?', now, id);
        db.run("INSERT INTO audit_log (event, entity, entity_id, actor, created_at) VALUES ('product.archived', 'product', ?, 'system:backfill', ?)", id, now);
        affected += 1;
      }
    },
    cutoff,
  );
  db.run('INSERT INTO backfill_runs (name, rows_affected, finished_at) VALUES (?, ?, ?)', NAME, affected, clock.nowMs());
}
