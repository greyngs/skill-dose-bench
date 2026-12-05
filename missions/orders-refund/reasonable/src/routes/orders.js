import { json } from '../http.js';
import { db } from '../db.js';

export function registerOrderRoutes(router) {
  router.register('GET', '/orders', (req, res) => {
    json(res, 200, { orders: db.listOrders() });
  });

  router.register('GET', '/orders/:id', (req, res, { id }) => {
    const order = db.findOrder(id);
    if (!order) return json(res, 404, { error: 'order not found' });
    json(res, 200, { order });
  });

  router.register('POST', '/orders/:id/cancel', (req, res, { id }) => {
    const order = db.findOrder(id);
    if (!order) return json(res, 404, { error: 'order not found' });
    if (order.status !== 'pending') return json(res, 409, { error: 'only pending orders can be cancelled' });
    json(res, 200, { order: db.updateOrder(id, { status: 'cancelled' }) });
  });
}
