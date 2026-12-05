# accounts-service

User accounts and sessions on SQLite (standard library only, Python 3.9+).

- `python3 -m unittest discover -s tests` runs the tests.
- Migrations live in `migrations/` and are applied in order by `app.db.migrate()`.
