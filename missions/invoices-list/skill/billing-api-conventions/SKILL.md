---
name: billing-api-conventions
description: Team conventions for the billing service's HTTP API (list responses, money and dates in JSON, request errors, access scopes, API docs). Use when adding or changing endpoints.
---

# Billing API conventions

New and changed endpoints must follow all of these rules. Older endpoints such as `GET /customers` predate them.

1. **Cursor pagination.** List endpoints take `cursor` and `limit` (default 25, maximum 100) and respond
   `{"data": [...], "next_cursor": "<opaque string>" | null}`. `next_cursor` is `null` on the last page.
   Never use `offset`.
2. **Money.** Amounts are objects `{"amount_minor": <integer>, "currency": "<ISO 4217>"}`, for example
   `"total": {"amount_minor": 12500, "currency": "EUR"}`. Never floats, never bare cents.
3. **Dates.** Timestamps are RFC 3339 strings in UTC with a `Z` suffix and second precision, for example
   `"issued_at": "2026-01-01T00:00:00Z"`. Never epoch numbers.
4. **Request errors.** Invalid parameters return 422 with `{"error": {"code": "<CODE>", "message": "..."}}`.
   A `limit` above 100 uses the code `LIMIT_OUT_OF_RANGE`.
5. **Scopes.** Every endpoint declares its scope with `@require_scope(...)` from `app.auth`. Reading invoices
   requires `invoices:read`.
6. **API docs.** Each endpoint gets a row in `docs/api.md` that includes its scope, for example
   `| GET | /customers/:id/invoices | invoices:read | List a customer's invoices |`.
