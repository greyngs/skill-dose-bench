// In-memory store. reset() restores the seed data and the id counters (used by tests).
const seedProducts = () => [
  { sku: 'SKU-MUG', name: 'Mug', priceCents: 1200 },
  { sku: 'SKU-TEE', name: 'T-shirt', priceCents: 2500 },
  { sku: 'SKU-PEN', name: 'Pen', priceCents: 350 },
];

let products = seedProducts();
let carts = new Map();
let orders = [];
let nextCart = 1;
let nextOrder = 1;

const copy = (value) => structuredClone(value);

export const db = {
  reset() {
    products = seedProducts();
    carts = new Map();
    orders = [];
    nextCart = 1;
    nextOrder = 1;
  },
  listProducts() {
    return copy(products);
  },
  findProduct(sku) {
    const product = products.find((p) => p.sku === sku);
    return product ? copy(product) : null;
  },
  createCart(items = []) {
    const cart = { id: `cart-${nextCart++}`, status: 'open', items: copy(items) };
    carts.set(cart.id, cart);
    return copy(cart);
  },
  findCart(id) {
    return carts.has(id) ? copy(carts.get(id)) : null;
  },
  saveCart(cart) {
    carts.set(cart.id, copy(cart));
    return copy(cart);
  },
  createOrder(cartId, totalCents) {
    const order = { id: `ord-${nextOrder++}`, cartId, totalCents };
    orders.push(order);
    return copy(order);
  },
};
