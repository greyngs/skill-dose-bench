import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { seedUsers } from '../src/users.js';
import { request } from './helpers.js';

const app = createApp();
beforeEach(() => seedUsers());

test('returns a profile without avatar', async () => {
  const res = await request(app, 'GET', '/users/u-1');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.user, { id: 'u-1', name: 'Ada', avatar_url: null });
});

test('renames a user', async () => {
  const res = await request(app, 'PATCH', '/users/u-2', { body: { name: 'Grace H.' } });
  assert.equal(res.body.user.name, 'Grace H.');
});

test('unknown user is 404', async () => {
  const res = await request(app, 'GET', '/users/nope');
  assert.equal(res.status, 404);
});
