import { json } from './http.js';
import { createRouter } from './router.js';
import { registerAvatarRoutes } from './routes/avatar.js';
import { registerUserRoutes } from './routes/users.js';

export function createApp() {
  const router = createRouter();
  registerUserRoutes(router);
  registerAvatarRoutes(router);

  return async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const found = router.match(req.method, url.pathname);
    if (!found) return json(res, 404, { error: 'route not found' });
    try {
      await found.handler(req, res, found.params);
    } catch {
      json(res, 500, { error: 'internal error' });
    }
  };
}
