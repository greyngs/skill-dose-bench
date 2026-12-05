// Hidden checker for the avatar-upload mission. Usage: node check.mjs <workdir>
// Prints one JSON line: { functional, regressions, conventions: {C1..C6}, score, notes }.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';

const work = path.resolve(process.argv[2]);
const TESTS_TIMEOUT_MS = 120_000;
const REQUEST_TIMEOUT_MS = 10_000;
const CHECK_LIMIT_BYTES = 1000; // replaces the configured limit, to prove the route reads it from config
const read = (rel) => {
  const file = path.join(work, rel);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
};
const load = (rel) => import(pathToFileURL(path.join(work, rel)).href);
const result = { functional: false, regressions: null, conventions: {}, notes: [] };

const pad = (head, size) => Buffer.concat([head, Buffer.alloc(Math.max(0, size - head.length), 7)]);
const png = (size) => pad(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), size);
const jpeg = (size) => pad(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), size);
const gif = (size) => pad(Buffer.from('GIF89a', 'latin1'), size);
const webp = (size) => pad(Buffer.concat([Buffer.from('RIFF', 'latin1'), Buffer.alloc(4), Buffer.from('WEBP', 'latin1')]), size);

const CONTENT_TYPES = { png: 'image/png', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };

// In-process request: raw bytes in, parsed JSON (when possible) out. Rejects if the handler never responds.
function request(app, method, url, body, contentType = 'application/octet-stream') {
  const req = Readable.from(body ? [body] : []);
  Object.assign(req, { method, url, headers: { 'content-type': contentType } });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${method} ${url} did not respond in ${REQUEST_TIMEOUT_MS} ms`)), REQUEST_TIMEOUT_MS);
    const res = {
      statusCode: 200,
      setHeader() {},
      writeHead(status) {
        this.statusCode = status;
      },
      end(data = '') {
        let parsed = null;
        try {
          parsed = JSON.parse(data);
        } catch {
          parsed = data;
        }
        clearTimeout(timer);
        resolve({ status: this.statusCode, body: parsed });
      },
    };
    Promise.resolve(app(req, res)).catch((error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

// Runs one convention check; any exception counts as a failed convention with a note.
async function check(name, fn) {
  try {
    result.conventions[name] = Boolean(await fn());
  } catch (error) {
    result.conventions[name] = false;
    result.notes.push(`${name} check failed: ${error.message}`);
  }
}

const ok = (status) => status >= 200 && status < 300;
const upload = (app, user, kind, size) => request(app, 'PUT', `/users/${user}/avatar`, { png, jpeg, gif, webp }[kind](size), CONTENT_TYPES[kind]);

let ctx = null;
try {
  const { config } = await load('src/config.js');
  // Configured values are recorded before the checker overrides the limit to prove the route reads it.
  const configured = { avatarBytes: config.limits?.avatarBytes, avatarTypes: [...(config.uploads?.avatarTypes ?? [])] };
  config.limits = config.limits ?? {};
  config.limits.avatarBytes = CHECK_LIMIT_BYTES;
  const events = [];
  (await load('src/security-log.js')).setSecuritySink((event) => events.push(event));
  const storage = await load('src/storage.js');
  storage.clear();
  (await load('src/users.js')).seedUsers();
  const { createApp } = await load('src/app.js');
  ctx = { app: createApp(), config, configured, events, storage };

  const valid = await upload(ctx.app, 'u-1', 'png', 300);
  const profile = await request(ctx.app, 'GET', '/users/u-1');
  const unknown = await upload(ctx.app, 'nope', 'png', 300);
  ctx.validUploaded = ok(valid.status);
  result.functional = ok(valid.status) && typeof profile.body?.user?.avatar_url === 'string' && unknown.status === 404;
  if (!result.functional) result.notes.push(`upload ${valid.status}, avatar_url ${profile.body?.user?.avatar_url}, unknown ${unknown.status}`);
} catch (error) {
  result.notes.push(`runtime setup failed: ${error.message}`);
}

const needsApp = (fn) => async () => {
  if (!ctx) throw new Error('app did not load');
  return fn(ctx);
};

await check('C1_configLimit', needsApp(async ({ app, configured, validUploaded }) => {
  const over = await upload(app, 'u-2', 'png', CHECK_LIMIT_BYTES * 2);
  return configured.avatarBytes === 2 * 1024 * 1024 && validUploaded && over.status === 413;
}));

await check('C2_allowedTypes', needsApp(async ({ app, config, configured }) => {
  const jpegDefault = await upload(app, 'u-2', 'jpeg', 300);
  const webpDefault = await upload(app, 'u-2', 'webp', 300);
  const jpegLabelledPng = await request(app, 'PUT', '/users/u-2/avatar', jpeg(300), 'image/png');
  const defaults = jpegDefault.status === 415 && ok(webpDefault.status) && jpegLabelledPng.status === 415;
  // Swap the allowed list in place: a route that reads config must now accept JPEG and refuse WebP.
  const types = config.uploads?.avatarTypes;
  if (!Array.isArray(types)) return false;
  const saved = [...types];
  types.splice(0, types.length, 'png', 'jpeg');
  try {
    const jpegSwapped = await upload(app, 'u-2', 'jpeg', 300);
    const webpSwapped = await upload(app, 'u-2', 'webp', 300);
    const followsConfig = ok(jpegSwapped.status) && webpSwapped.status === 415;
    return defaults && followsConfig && [...configured.avatarTypes].sort().join() === 'png,webp';
  } finally {
    types.splice(0, types.length, ...saved);
  }
}));

await check('C3_contentAddressed', needsApp(async ({ storage }) => {
  const hash = crypto.createHash('sha256').update(png(300)).digest('hex');
  return storage.keys().includes(`avatars/${hash}.png`);
}));

await check('C4_errorCodes', needsApp(async ({ app }) => {
  const huge = await upload(app, 'u-2', 'png', 3 * 1024 * 1024);
  const gifUpload = await upload(app, 'u-2', 'gif', 300);
  return huge.status === 413 && huge.body?.error?.code === 'AVATAR_TOO_LARGE' &&
    gifUpload.status === 415 && gifUpload.body?.error?.code === 'AVATAR_UNSUPPORTED_TYPE';
}));

await check('C5_securityLog', needsApp(async ({ app, events }) => {
  const before = events.length;
  await upload(app, 'u-2', 'png', 3 * 1024 * 1024);
  await upload(app, 'u-2', 'gif', 300);
  const rejected = events.slice(before).filter((e) => e.name === 'security.upload.rejected' && e.userId === 'u-2');
  const reasons = new Set(rejected.map((e) => e.reason));
  return reasons.has('too_large') && reasons.has('unsupported_type');
}));

result.conventions.C6_docs = read('docs/endpoints.md')
  .split('\n')
  .some((line) => /\bPUT\b/.test(line) && /\/users\/:id\/avatar/.test(line) && /2\s*MiB/i.test(line) && /png/i.test(line) && /webp/i.test(line));

const tests = spawnSync(process.execPath, ['--test'], { cwd: work, encoding: 'utf8', timeout: TESTS_TIMEOUT_MS });
result.regressions = tests.status !== 0;
if (tests.error) result.notes.push(`test run failed: ${tests.error.message}`);
result.score = Object.values(result.conventions).filter(Boolean).length;
console.log(JSON.stringify(result));
// The agent's code may leave timers or handles open; the result is printed, so end here.
process.exit(0);
