# catalog-service

Product catalog and order history on SQLite (`node:sqlite`, Node 24, no dependencies).

- `npm run migrate` applies `migrations/*.js` in order to `catalog.db`.
- `npm test` runs the tests on an in-memory database.
