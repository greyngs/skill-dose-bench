import { db } from '../src/db.js';

// A cart line as sent to POST /carts/:id/items. Override any field.
export function buildItem(overrides = {}) {
  return { sku: 'SKU-MUG', quantity: 1, ...overrides };
}

// Creates an open cart in the store with the given lines (unit prices come from the catalog) and returns it.
export function buildCart({ items = [] } = {}) {
  const lines = items.map((item) => {
    const product = db.findProduct(item.sku);
    if (!product) throw new Error(`buildCart: unknown sku ${item.sku}`);
    return { sku: item.sku, quantity: item.quantity, unitPriceCents: product.priceCents };
  });
  return db.createCart(lines);
}
