import { json, readRaw } from '../http.js';
import { findOrder, setStatus } from '../orders.js';
import { verify } from '../signature.js';

const STATUS_BY_EVENT = { 'payment.succeeded': 'paid', 'payment.failed': 'payment_failed' };

export function registerWebhookRoutes(router, { secret }) {
  router.register('POST', '/webhooks/payments', async (req, res) => {
    const raw = await readRaw(req);
    if (!verify(raw, req.headers['x-signature'], secret)) return json(res, 401, { error: 'invalid signature' });

    let event;
    try {
      event = JSON.parse(raw.toString('utf8'));
    } catch {
      return json(res, 400, { error: 'invalid JSON' });
    }
    const status = STATUS_BY_EVENT[event.type];
    if (!status) return json(res, 400, { error: 'unsupported event' });

    const order = findOrder(event.data?.order_id);
    if (!order) return json(res, 404, { error: 'unknown order' });

    try {
      setStatus(order.id, status);
    } catch (error) {
      console.error('webhook processing failed', error);
      return json(res, 500, { error: 'internal error' });
    }
    json(res, 200, { ok: true });
  });
}
