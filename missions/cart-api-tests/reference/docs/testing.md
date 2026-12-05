# Testing

Run everything with `npm test` (or `node --test`). Tests call the app in-process through `request()` in
`test/helpers.js`, so no port is opened.

## Suites

- test/products.test.js — product endpoints
- test/carts.test.js — cart endpoints
