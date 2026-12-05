---
name: payments-observability
description: Team conventions for logging and metrics in the checkout service's payment code (event names, request correlation, personal data, failure metrics, runbooks). Use when adding or changing logging, metrics or error reporting.
---

# Payments observability conventions

Payment code must follow all of these rules. Older code that uses `console.*` predates them.

1. **Structured logger.** Log with `log.event(name, fields, level)` from `src/log.js`. No `console.*` in
   payment routes.
2. **Event names.** Webhook events are named `payments.webhook.<outcome>`:
   - `payments.webhook.received` when a delivery arrives;
   - `payments.webhook.rejected` when it is refused before processing (bad signature, invalid JSON, unsupported
     event type), level `warn`;
   - `payments.webhook.failed` when processing fails (unknown order, internal error), level `error`;
   - `payments.webhook.processed` when it succeeds.
3. **Correlation.** Every event carries `correlation_id`, taken from the `x-correlation-id` request header
   (generate one with `crypto.randomUUID()` if it is missing).
4. **Personal data.** Never log provider payloads or customer fields directly: pass any payload or object
   through `redact()` from `src/redact.js` first. Emails and card digits must never reach the logs.
5. **Failure metric.** Each rejected or failed delivery increments
   `inc('webhook_failures_total', { reason })` from `src/metrics.js`, with `reason` one of `invalid_signature`,
   `invalid_json`, `unsupported_event`, `unknown_order`, `internal_error`.
6. **Runbook.** Logging changes come with a section in `docs/runbooks.md` that lists the event names and what
   on-call should do for each.
