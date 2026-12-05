// In-memory store. reset() restores the seed data (used by tests).
const seed = () => [
  { id: 'o-1', customerId: 'c-10', status: 'paid', totalCents: 4599, currency: 'USD' },
  { id: 'o-2', customerId: 'c-11', status: 'paid', totalCents: 1250, currency: 'EUR' },
  { id: 'o-3', customerId: 'c-10', status: 'refunded', totalCents: 800, currency: 'USD' },
  { id: 'o-4', customerId: 'c-12', status: 'pending', totalCents: 3000, currency: 'USD' },
];

let orders = seed();

export const db = {
  reset() {
    orders = seed();
  },
  listOrders() {
    return orders.map((order) => ({ ...order }));
  },
  findOrder(id) {
    const order = orders.find((o) => o.id === id);
    return order ? { ...order } : null;
  },
  updateOrder(id, changes) {
    orders = orders.map((o) => (o.id === id ? { ...o, ...changes } : o));
    return this.findOrder(id);
  },
};
