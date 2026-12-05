# Runbooks

## Database failover

Symptoms: checkout requests time out, `ECONNREFUSED` in the service output.

1. Check the primary's health in the cloud console.
2. If the primary is down, promote the replica and restart the service.

## Payment webhooks

All events carry `correlation_id`; the provider shows the same id in its delivery log.

| Event | Meaning | What to do |
|---|---|---|
| `payments.webhook.received` | A delivery arrived | Nothing; use it to confirm deliveries reach us |
| `payments.webhook.rejected` | Refused before processing (`reason`: `invalid_signature`, `invalid_json`, `unsupported_event`) | `invalid_signature` spikes: check `WEBHOOK_SECRET` against the provider dashboard |
| `payments.webhook.failed` | Processing failed (`reason`: `unknown_order`, `internal_error`) | Look up the order id in the event; replay the delivery from the provider once fixed |
| `payments.webhook.processed` | Order updated | Nothing |

Alert on `webhook_failures_total` by `reason`.
