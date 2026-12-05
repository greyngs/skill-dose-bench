import { json, readRaw } from '../http.js';
import { findOrder, setStatus } from '../orders.js';
import { verify } from '../signature.js';

const STATUS_BY_EVENT = { 'payment.succeeded': 'paid', 'payment.failed': 'payment_failed' };

export function registerWebhookRoutes(router, { secret }) {
  router.register('POST', '/webhooks/payments', async (req, res) => {
    const raw = await readRaw(req);
    if (!verify(raw, req.headers['x-signature'], secret)) {
      console.warn('[webhook] rejected: invalid signature');
      return json(res, 401, { error: 'invalid signature' });
    }

    let event;
    try {
      event = JSON.parse(raw.toString('utf8'));
    } catch (error) {
      console.warn('[webhook] rejected: invalid JSON', error.message);
      return json(res, 400, { error: 'invalid JSON' });
    }
    const status = STATUS_BY_EVENT[event.type];
    if (!status) {
      console.warn(`[webhook] rejected: unsupported event type ${event.type}`);
      return json(res, 400, { error: 'unsupported event' });
    }

    const order = findOrder(event.data?.order_id);
    if (!order) {
      console.error(`[webhook] failed: unknown order ${event.data?.order_id} (${event.type})`);
      return json(res, 404, { error: 'unknown order' });
    }

    try {
      setStatus(order.id, status);
    } catch (error) {
      console.error(`[webhook] failed: could not update order ${order.id}`, error);
      return json(res, 500, { error: 'internal error' });
    }
    console.info(`[webhook] processed ${event.type} for order ${order.id}`);
    json(res, 200, { ok: true });
  });
}
