import { Readable } from 'node:stream';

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
