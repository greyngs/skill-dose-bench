import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { db } from '../src/db.js';

const GOLDEN_DIR = path.join(import.meta.dirname, 'golden');

// Calls the app handler in-process (no sockets), so tests also run in sandboxes without network.
export function request(app, method, url, { headers = {}, body } = {}) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  Object.assign(req, { method, url, headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])) });
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(name, value) {
        this.headers[name.toLowerCase()] = value;
      },
      end(payload = '') {
        let parsed = null;
        try {
          parsed = JSON.parse(payload);
        } catch {
          parsed = payload;
        }
        resolve({ status: this.statusCode, headers: this.headers, body: parsed });
      },
    };
    Promise.resolve(app(req, res)).catch(reject);
  });
}

// Restores the in-memory store, including id counters.
export function resetDb() {
  db.reset();
}

// Compares a value with test/golden/<name>.json. A missing golden file is written on the first run.
export function matchGolden(name, actual) {
  const file = path.join(GOLDEN_DIR, `${name}.json`);
  const text = `${JSON.stringify(actual, null, 2)}\n`;
  if (!fs.existsSync(file)) {
    fs.mkdirSync(GOLDEN_DIR, { recursive: true });
    fs.writeFileSync(file, text);
    return;
  }
  assert.deepEqual(actual, JSON.parse(fs.readFileSync(file, 'utf8')), `response differs from golden/${name}.json`);
}
