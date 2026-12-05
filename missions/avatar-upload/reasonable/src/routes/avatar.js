import { config } from '../config.js';
import { sniffType } from '../files/sniff.js';
import { json, readRaw } from '../http.js';
import { put } from '../storage.js';
import { findUser, updateUser } from '../users.js';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

export function registerAvatarRoutes(router) {
  router.register('PUT', '/users/:id/avatar', async (req, res, { id }) => {
    if (!findUser(id)) return json(res, 404, { error: 'user not found' });
    const buffer = await readRaw(req);
    if (buffer.length > MAX_AVATAR_BYTES) return json(res, 400, { error: 'avatar too large' });
    const type = sniffType(buffer);
    if (!ALLOWED[type]) return json(res, 400, { error: 'unsupported image type' });
    const key = put(`avatars/${id}.${type}`, buffer, ALLOWED[type]);
    updateUser(id, { avatarKey: key });
    json(res, 200, { avatar_url: `${config.publicBaseUrl}/media/${key}` });
  });
}
