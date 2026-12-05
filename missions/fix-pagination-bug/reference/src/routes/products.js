import { json } from '../http.js';
import { paginate } from '../paginate.js';
import { PRODUCTS } from '../products.js';

export function registerProductRoutes(router) {
  router.register('GET', '/products', (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const page = Number(url.searchParams.get('page') ?? 1);
    const perPage = Number(url.searchParams.get('perPage') ?? 20);
    try {
      json(res, 200, paginate(PRODUCTS, { page, perPage }));
    } catch (error) {
      if (error instanceof RangeError) return json(res, 400, { error: error.message });
      throw error;
    }
  });
}
