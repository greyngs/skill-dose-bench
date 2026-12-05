// Orders awaiting payment (in-memory store).
const orders = new Map();

export function seedOrders() {
  orders.clear();
  orders.set('o-1', { id: 'o-1', status: 'pending', amountCents: 4599 });
  orders.set('o-2', { id: 'o-2', status: 'pending', amountCents: 1250 });
}

export function findOrder(id) {
  return orders.get(id) ?? null;
}

export function setStatus(id, status) {
  const order = orders.get(id);
  if (order) orders.set(id, { ...order, status });
}

seedOrders();
