import { json } from './http.js';
import { createRouter } from './router.js';
import { registerWebhookRoutes } from './routes/webhooks.js';

export function createApp({ secret = process.env.WEBHOOK_SECRET } = {}) {
  const router = createRouter();
  registerWebhookRoutes(router, { secret });

  return async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const found = router.match(req.method, url.pathname);
    if (!found) return json(res, 404, { error: 'route not found' });
    try {
      await found.handler(req, res, found.params);
    } catch (error) {
      console.error(error);
      json(res, 500, { error: 'internal error' });
    }
  };
}
