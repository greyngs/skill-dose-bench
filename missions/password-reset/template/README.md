# auth-service

Accounts, sessions and login on SQLite (standard library only, Python 3.12+).

- `python3 -m unittest discover -s tests -t .` runs the tests.
- Migrations live in `migrations/` and are applied in order by `app.db.migrate()`.
- `app.mailer` is a fake mailer in this repo: messages are kept in `mailer.outbox`.
