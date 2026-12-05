import { json } from '../http.js';
import { HttpError } from '../errors.js';
import { db } from '../db.js';

export function registerProductRoutes(router) {
  router.register('GET', '/products', (req, res) => json(res, 200, { products: db.listProducts() }));

  router.register('GET', '/products/:sku', (req, res, { sku }) => {
    const product = db.findProduct(sku);
    if (!product) throw new HttpError(404, 'PRODUCT_NOT_FOUND', `no product ${sku}`);
    json(res, 200, { product });
  });
}
