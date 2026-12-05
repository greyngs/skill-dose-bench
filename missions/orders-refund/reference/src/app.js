import { json } from './http.js';
import { createRouter } from './router.js';
import { HttpError } from './errors/http-error.js';
import { registerOrderRoutes } from './routes/orders.js';
import { registerRefundRoute } from './routes/refund.js';

export function createApp() {
  const router = createRouter();
  registerOrderRoutes(router);
  registerRefundRoute(router);

  return async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const found = router.match(req.method, url.pathname);
    if (!found) return json(res, 404, { error: 'route not found' });
    try {
      await found.handler(req, res, found.params);
    } catch (error) {
      if (error instanceof HttpError) {
        return json(res, error.status, { error: { code: error.code, message: error.message } });
      }
      json(res, 500, { error: 'internal error' });
    }
  };
}
