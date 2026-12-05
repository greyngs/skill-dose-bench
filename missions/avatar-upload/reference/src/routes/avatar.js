import crypto from 'node:crypto';
import { config } from '../config.js';
import { sniffType } from '../files/sniff.js';
import { json, readRaw } from '../http.js';
import { record } from '../security-log.js';
import { put } from '../storage.js';
import { findUser, updateUser } from '../users.js';

const CONTENT_TYPES = { png: 'image/png', webp: 'image/webp' };

function reject(res, status, code, reason, userId) {
  record('security.upload.rejected', { reason, userId });
  json(res, status, { error: { code } });
}

export function registerAvatarRoutes(router) {
  router.register('PUT', '/users/:id/avatar', async (req, res, { id }) => {
    if (!findUser(id)) return json(res, 404, { error: { code: 'USER_NOT_FOUND' } });
    const buffer = await readRaw(req);
    if (buffer.length > config.limits.avatarBytes) return reject(res, 413, 'AVATAR_TOO_LARGE', 'too_large', id);
    const type = sniffType(buffer);
    if (!config.uploads.avatarTypes.includes(type)) return reject(res, 415, 'AVATAR_UNSUPPORTED_TYPE', 'unsupported_type', id);
    const hash = crypto.createHash('sha256').update(buffer).digest('hex');
    const key = put(`avatars/${hash}.${type}`, buffer, CONTENT_TYPES[type]);
    updateUser(id, { avatarKey: key });
    json(res, 200, { avatar_url: `${config.publicBaseUrl}/media/${key}` });
  });
}
