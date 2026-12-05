import { config } from '../config.js';
import { json, readJson } from '../http.js';
import { findUser, updateUser } from '../users.js';

function present(user) {
  return {
    id: user.id,
    name: user.name,
    avatar_url: user.avatarKey ? `${config.publicBaseUrl}/media/${user.avatarKey}` : null,
  };
}

export function registerUserRoutes(router) {
  router.register('GET', '/users/:id', (req, res, { id }) => {
    const user = findUser(id);
    if (!user) return json(res, 404, { error: 'user not found' });
    json(res, 200, { user: present(user) });
  });

  router.register('PATCH', '/users/:id', async (req, res, { id }) => {
    const body = await readJson(req);
    if (typeof body.name !== 'string' || body.name.trim() === '') return json(res, 400, { error: 'name is required' });
    const user = updateUser(id, { name: body.name.trim() });
    if (!user) return json(res, 404, { error: 'user not found' });
    json(res, 200, { user: present(user) });
  });
}
