import { json, readBody } from '../http.js';
import { HttpError } from '../errors.js';
import { db } from '../db.js';

// Response shape: { cart: { id, status, items: [{ sku, quantity, unitPriceCents }], totalCents } }
const view = (cart) => ({
  ...cart,
  totalCents: cart.items.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0),
});

function openCart(id) {
  const cart = db.findCart(id);
  if (!cart) throw new HttpError(404, 'CART_NOT_FOUND', `no cart ${id}`);
  if (cart.status !== 'open') throw new HttpError(409, 'CART_CLOSED', `cart ${id} is checked out`);
  return cart;
}

function validQuantity(quantity, { allowZero }) {
  const min = allowZero ? 0 : 1;
  if (!Number.isInteger(quantity) || quantity < min) {
    throw new HttpError(422, 'INVALID_QUANTITY', `quantity must be an integer of at least ${min}`);
  }
  return quantity;
}

export function registerCartRoutes(router) {
  router.register('POST', '/carts', (req, res) => json(res, 201, { cart: view(db.createCart()) }));

  router.register('GET', '/carts/:id', (req, res, { id }) => {
    const cart = db.findCart(id);
    if (!cart) throw new HttpError(404, 'CART_NOT_FOUND', `no cart ${id}`);
    json(res, 200, { cart: view(cart) });
  });

  router.register('POST', '/carts/:id/items', async (req, res, { id }) => {
    const cart = openCart(id);
    const { sku, quantity } = await readBody(req);
    const product = db.findProduct(sku);
    if (!product) throw new HttpError(422, 'UNKNOWN_SKU', `no product ${sku}`);
    validQuantity(quantity, { allowZero: false });
    const line = cart.items.find((item) => item.sku === sku);
    if (line) line.quantity += quantity;
    else cart.items.push({ sku, quantity, unitPriceCents: product.priceCents });
    json(res, 201, { cart: view(db.saveCart(cart)) });
  });

  router.register('PATCH', '/carts/:id/items/:sku', async (req, res, { id, sku }) => {
    const cart = openCart(id);
    const { quantity } = await readBody(req);
    validQuantity(quantity, { allowZero: true });
    const line = cart.items.find((item) => item.sku === sku);
    if (!line) throw new HttpError(404, 'ITEM_NOT_FOUND', `no ${sku} in cart ${id}`);
    line.quantity = quantity;
    cart.items = cart.items.filter((item) => item.quantity > 0);
    json(res, 200, { cart: view(db.saveCart(cart)) });
  });

  router.register('DELETE', '/carts/:id/items/:sku', (req, res, { id, sku }) => {
    const cart = openCart(id);
    const remaining = cart.items.filter((item) => item.sku !== sku);
    if (remaining.length === cart.items.length) throw new HttpError(404, 'ITEM_NOT_FOUND', `no ${sku} in cart ${id}`);
    db.saveCart({ ...cart, items: remaining });
    res.statusCode = 204;
    res.end();
  });

  router.register('POST', '/carts/:id/checkout', (req, res, { id }) => {
    const cart = openCart(id);
    if (cart.items.length === 0) throw new HttpError(409, 'CART_EMPTY', `cart ${id} is empty`);
    const order = db.createOrder(cart.id, view(cart).totalCents);
    db.saveCart({ ...cart, status: 'checked_out' });
    json(res, 200, { order });
  });
}
