import { Readable } from 'node:stream';

// Calls the app handler in-process (no sockets), so tests also run in sandboxes without network.
// A Buffer body is sent as raw bytes; anything else is sent as JSON.
export function request(app, method, url, { headers = {}, body } = {}) {
  const payload = body === undefined ? [] : [Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body))];
  const req = Readable.from(payload);
  Object.assign(req, { method, url, headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])) });
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(name, value) {
        this.headers[name.toLowerCase()] = value;
      },
      end(data = '') {
        let parsed = null;
        try {
          parsed = JSON.parse(data);
        } catch {
          parsed = data;
        }
        resolve({ status: this.statusCode, headers: this.headers, body: parsed });
      },
    };
    Promise.resolve(app(req, res)).catch(reject);
  });
}
