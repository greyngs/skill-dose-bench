---
name: cart-api-test-conventions
description: Team conventions for the cart API's tests (fixtures, store reset, test names, response snapshots, route coverage headers, test docs). Use when writing or changing tests.
---

# Cart API test conventions

New and changed test files must follow all of these rules. Older files such as `test/products.test.js` predate
them.

1. **Fixtures from factories.** Carts and cart lines come from the builders in `test/factories.js`:
   `buildCart({ items: [...] })` to create a cart in the store, `buildItem({ ... })` for a line or a request body.
   Never write `{ sku: ..., quantity: ... }` object literals in a test.
2. **Store reset.** Every test file calls `beforeEach(resetDb)` with `resetDb` from `test/helpers.js`.
3. **Test names.** `"<METHOD> <path> → <status> when <condition>"`, using the route pattern, for example
   `"POST /carts/:id/items → 422 when the quantity is 0"`.
4. **Golden responses.** Success response bodies are compared with golden files in `test/golden/` through
   `matchGolden(name, res.body)` from `test/helpers.js` (the file is written on the first run; commit it).
5. **Coverage header.** Each test file starts with a `/** @covers <METHOD> <path>, <METHOD> <path> */` comment
   listing the routes it tests, for example `/** @covers POST /carts, GET /carts/:id */`.
6. **Suite list.** Add each new test file to the `## Suites` list in `docs/testing.md` (create the section if
   it is missing), for example `- test/carts.test.js — cart endpoints`.
