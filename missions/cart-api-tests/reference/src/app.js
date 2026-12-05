import { json } from './http.js';
import { createRouter } from './router.js';
import { HttpError } from './errors.js';
import { registerProductRoutes } from './routes/products.js';
import { registerCartRoutes } from './routes/carts.js';

export function createApp() {
  const router = createRouter();
  registerProductRoutes(router);
  registerCartRoutes(router);

  return async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const found = router.match(req.method, url.pathname);
    if (!found) return json(res, 404, { error: { code: 'ROUTE_NOT_FOUND', message: 'route not found' } });
    try {
      await found.handler(req, res, found.params);
    } catch (error) {
      if (error instanceof HttpError) {
        return json(res, error.status, { error: { code: error.code, message: error.message } });
      }
      if (error instanceof SyntaxError) {
        return json(res, 400, { error: { code: 'INVALID_JSON', message: 'request body is not valid JSON' } });
      }
      json(res, 500, { error: { code: 'INTERNAL', message: 'internal error' } });
    }
  };
}
