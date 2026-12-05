import crypto from 'node:crypto';
import { json, readRaw } from '../http.js';
import { log } from '../log.js';
import { inc } from '../metrics.js';
import { findOrder, setStatus } from '../orders.js';
import { redact } from '../redact.js';
import { verify } from '../signature.js';

const STATUS_BY_EVENT = { 'payment.succeeded': 'paid', 'payment.failed': 'payment_failed' };

export function registerWebhookRoutes(router, { secret }) {
  router.register('POST', '/webhooks/payments', async (req, res) => {
    const correlationId = req.headers['x-correlation-id'] ?? crypto.randomUUID();
    const rejected = (status, reason, fields = {}) => {
      inc('webhook_failures_total', { reason });
      log.event('payments.webhook.rejected', { correlation_id: correlationId, reason, ...fields }, 'warn');
      return json(res, status, { error: reason });
    };
    const failed = (status, reason, fields = {}) => {
      inc('webhook_failures_total', { reason });
      log.event('payments.webhook.failed', { correlation_id: correlationId, reason, ...fields }, 'error');
      return json(res, status, { error: reason });
    };

    const raw = await readRaw(req);
    log.event('payments.webhook.received', { correlation_id: correlationId, bytes: raw.length });
    if (!verify(raw, req.headers['x-signature'], secret)) return rejected(401, 'invalid_signature');

    let event;
    try {
      event = JSON.parse(raw.toString('utf8'));
    } catch {
      return rejected(400, 'invalid_json');
    }
    const status = STATUS_BY_EVENT[event.type];
    if (!status) return rejected(400, 'unsupported_event', { event_type: event.type });

    const order = findOrder(event.data?.order_id);
    if (!order) return failed(404, 'unknown_order', { event_type: event.type, data: redact(event.data) });

    try {
      setStatus(order.id, status);
    } catch (error) {
      return failed(500, 'internal_error', { order_id: order.id, error: error.message });
    }
    log.event('payments.webhook.processed', { correlation_id: correlationId, event_type: event.type, order_id: order.id, status });
    json(res, 200, { ok: true });
  });
}
