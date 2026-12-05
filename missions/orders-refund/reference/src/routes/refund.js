import { json } from '../http.js';
import { db } from '../db.js';
import { events } from '../events.js';
import { money } from '../money.js';
import { withIdempotency } from '../idempotency.js';
import { HttpError } from '../errors/http-error.js';
import { ORDER_ALREADY_REFUNDED, ORDER_NOT_FOUND, ORDER_NOT_REFUNDABLE } from '../errors/codes.js';

export function registerRefundRoute(router) {
  router.register('POST', '/orders/:id/refund', withIdempotency((req, res, { id }) => {
    const order = db.findOrder(id);
    if (!order) throw new HttpError(404, ORDER_NOT_FOUND);
    if (order.status === 'refunded') throw new HttpError(409, ORDER_ALREADY_REFUNDED);
    if (order.status !== 'paid') throw new HttpError(409, ORDER_NOT_REFUNDABLE);
    db.updateOrder(id, { status: 'refunded' });
    events.publish('order.refunded', { orderId: id, amountCents: order.totalCents });
    json(res, 200, { refund: { order_id: id, amount: money(order.totalCents, order.currency) } });
  }));
}
