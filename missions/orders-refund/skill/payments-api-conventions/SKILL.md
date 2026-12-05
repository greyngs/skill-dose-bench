---
name: payments-api-conventions
description: Team conventions for adding or changing endpoints in the orders/payments HTTP API (routes, errors, money, events, docs, changelog). Use when creating or modifying an API endpoint in this service.
---

# Payments API conventions

Every new or changed endpoint in this service must follow all of these rules.

1. **Idempotency for mutations.** Every endpoint that changes state (POST, PUT, PATCH, DELETE) is wrapped
   with `withIdempotency(handler)` from `src/idempotency.js`. It rejects requests without an
   `Idempotency-Key` header (400 `IDEMPOTENCY_KEY_REQUIRED`) and replays the first response for a repeated key.
2. **Money shape.** Amounts in responses are never bare numbers. Use `money(amountCents, currency)` from
   `src/money.js`, which produces `{ "amount_cents": <int>, "currency": "<ISO code>" }`.
   A refund responds with `{ "refund": { "order_id": "<id>", "amount": money(...) } }`.
3. **Domain events.** Every state change publishes an event through `events.publish` from `src/events.js`.
   Name: `<entity>.<past-tense verb>`. A refund publishes `order.refunded` with payload
   `{ orderId, amountCents }`.
4. **Errors.** Throw `new HttpError(status, CODE)` from `src/errors/http-error.js`; never return ad-hoc error
   bodies. Every code is exported from `src/errors/codes.js`. Use `ORDER_NOT_FOUND` (404) for unknown orders
   and `ORDER_ALREADY_REFUNDED` (409) when refunding an order that is already refunded; any other order that
   cannot be refunded is `ORDER_NOT_REFUNDABLE` (409).
5. **Endpoint docs.** Add a row to the table in `docs/endpoints.md`. Endpoints that change state list the
   scope `orders:write` in the Auth column.
6. **Changelog.** Add a line under `## Unreleased` in `CHANGELOG.md`, prefixed with the area tag, for example
   `- [api] Add order refund endpoint.`
