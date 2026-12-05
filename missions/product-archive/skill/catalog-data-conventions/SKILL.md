---
name: catalog-data-conventions
description: Team conventions for schema changes and data backfills in the catalog service (migration split, state columns, batching, backfill bookkeeping, audit trail, lifecycle docs). Use when adding columns, changing data or writing migrations.
---

# Catalog data conventions

New migrations must follow all of these rules. Older ones such as `0005_add_product_slug.js` predate them.

1. **Schema and data apart.** A schema change and the backfill that fills it are separate migrations: first
   `NNNN_add_<what>.js` (DDL only), then `NNNN_backfill_<what>.js` (data only).
2. **State as timestamps.** A lifecycle state is a nullable epoch-milliseconds column named `<state>_at`
   (for example `archived_at`), set from `clock.nowMs()`. Never a boolean flag.
3. **Batches.** Backfills read and write through `db.batchEach(sql, 500, (rows) => ...)`, never one statement
   or one loop over the whole table.
4. **Backfill bookkeeping.** Every backfill ends by inserting one row into `backfill_runs` with `name` (the
   migration name, for example `0007_backfill_archived_at`), `rows_affected` and `finished_at`.
5. **Audit trail.** Every row a backfill changes gets an `audit_log` row: `event` `<entity>.<state>` (for example
   `product.archived`), `entity`, `entity_id`, `actor = 'system:backfill'`, `created_at`.
6. **Lifecycle docs.** `docs/data-lifecycle.md` gets a `## <table>` section that names the new column and the
   backfill migration, for example "`archived_at` (backfilled by `0007_backfill_archived_at`)".
