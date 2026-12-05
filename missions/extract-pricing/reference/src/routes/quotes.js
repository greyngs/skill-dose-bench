import { json, readBody } from '../http.js';
import { CATALOG } from '../catalog.js';
import { priceQuote } from '../pricing.js';

export function registerQuoteRoutes(router) {
  // Body: { lines: [{ sku, quantity }] }. Responds with the priced quote.
  router.register('POST', '/quotes', async (req, res) => {
    const { lines = [] } = await readBody(req);
    if (!Array.isArray(lines) || lines.length === 0) return json(res, 422, { error: 'lines must be a non-empty array' });
    for (const line of lines) {
      if (!CATALOG[line.sku]) return json(res, 422, { error: `unknown sku ${line.sku}` });
      if (!Number.isInteger(line.quantity) || line.quantity < 1) return json(res, 422, { error: 'quantity must be a positive integer' });
    }
    json(res, 200, priceQuote(lines));
  });
}
