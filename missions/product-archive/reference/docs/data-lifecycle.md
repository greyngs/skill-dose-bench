# Data lifecycle

How long each table keeps its rows and what happens to them afterwards.

## orders

Kept forever (accounting). Never deleted.

## audit_log

Kept for 7 years, then exported to cold storage.

## products

Kept forever, because old orders reference them. A product with no sale in the last 12 months is archived:
`archived_at` (epoch ms) is set and the product disappears from the catalog (backfilled by
`0007_backfill_archived_at`).
