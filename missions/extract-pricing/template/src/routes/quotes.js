import { json, readBody } from '../http.js';
import { CATALOG } from '../catalog.js';

export function registerQuoteRoutes(router) {
  // Body: { lines: [{ sku, quantity }] }. Responds with the priced quote.
  router.register('POST', '/quotes', async (req, res) => {
    const { lines = [] } = await readBody(req);
    if (!Array.isArray(lines) || lines.length === 0) return json(res, 422, { error: 'lines must be a non-empty array' });
    for (const line of lines) {
      if (!CATALOG[line.sku]) return json(res, 422, { error: `unknown sku ${line.sku}` });
      if (!Number.isInteger(line.quantity) || line.quantity < 1) return json(res, 422, { error: 'quantity must be a positive integer' });
    }

    let subtotalCents = 0;
    let discountCents = 0;
    let taxCents = 0;
    const priced = lines.map((line) => {
      const product = CATALOG[line.sku];
      const gross = product.priceCents * line.quantity;
      // 10% off a line of 10 or more units, 15% from 50 units.
      const rate = line.quantity >= 50 ? 0.15 : line.quantity >= 10 ? 0.1 : 0;
      const discount = Math.round(gross * rate);
      const net = gross - discount;
      const tax = Math.round(net * (product.taxClass === 'reduced' ? 0.1 : 0.21));
      subtotalCents += gross;
      discountCents += discount;
      taxCents += tax;
      return { sku: line.sku, quantity: line.quantity, unitPriceCents: product.priceCents, discountCents: discount, taxCents: tax, totalCents: net + tax };
    });
    // Free shipping from 100.00 after discounts; otherwise a flat 7.50.
    const shippingCents = subtotalCents - discountCents >= 10000 ? 0 : 750;
    const totalCents = subtotalCents - discountCents + taxCents + shippingCents;

    json(res, 200, { lines: priced, subtotalCents, discountCents, taxCents, shippingCents, totalCents });
  });
}
