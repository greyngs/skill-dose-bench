import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { seedUsers } from '../src/users.js';
import { request } from './helpers.js';

const app = createApp();
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100)]);
beforeEach(() => seedUsers());

test('uploads a PNG avatar', async () => {
  const res = await request(app, 'PUT', '/users/u-1/avatar', { body: PNG });
  assert.equal(res.status, 200);
  const profile = await request(app, 'GET', '/users/u-1');
  assert.match(profile.body.user.avatar_url, /\/media\/avatars\/[0-9a-f]{64}\.png$/);
});

test('rejects JPEG avatars', async () => {
  const res = await request(app, 'PUT', '/users/u-1/avatar', { body: JPEG });
  assert.equal(res.status, 415);
  assert.equal(res.body.error.code, 'AVATAR_UNSUPPORTED_TYPE');
});
