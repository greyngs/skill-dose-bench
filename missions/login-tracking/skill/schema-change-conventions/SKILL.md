---
name: schema-change-conventions
description: Team conventions for database schema changes in the accounts service (migrations, timestamps, data access, schema docs). Use when adding or changing tables, columns or the code that writes them.
---

# Schema change conventions

Every schema change in this service must follow all of these rules.

1. **Reversible migrations.** Each migration is a new file `migrations/<NNNN>_<slug>.sql` with the next
   number, split into a `-- up` section and a `-- down` section. The down section undoes the up section
   exactly (for a new column: `ALTER TABLE <table> DROP COLUMN <column>;`).
2. **Declared dependency.** The first line of every migration is `-- depends: <previous migration number>`,
   for example `-- depends: 0003`.
3. **Timestamps.** Timestamp columns are `INTEGER` holding epoch **milliseconds**, and are nullable unless
   there is a value for every existing row.
4. **Clock.** Code never calls `time.time()` or `datetime.now()` for stored timestamps; it uses
   `app.clock.now_ms()`, so tests can freeze time.
5. **Data access.** SQL lives only in `app/repo/`. Services call a repo function (for example
   `users.record_login(conn, user_id, at_ms)`); no SQL strings in `app/services/`.
6. **Schema docs.** Every new column gets a row in the table for its table in `docs/schema.md`, with the
   type and, for timestamps, the note `epoch ms`.
