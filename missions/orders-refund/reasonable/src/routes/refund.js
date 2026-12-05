import { json } from '../http.js';
import { db } from '../db.js';

export function registerRefundRoute(router) {
  router.register('POST', '/orders/:id/refund', (req, res, { id }) => {
    const order = db.findOrder(id);
    if (!order) return json(res, 404, { error: 'order not found' });
    if (order.status !== 'paid') return json(res, 409, { error: 'only paid orders can be refunded' });
    const updated = db.updateOrder(id, { status: 'refunded' });
    json(res, 200, { order: updated, refundedCents: order.totalCents });
  });
}
