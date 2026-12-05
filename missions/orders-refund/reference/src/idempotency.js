import { json } from './http.js';
import { HttpError } from './errors/http-error.js';
import { IDEMPOTENCY_KEY_REQUIRED } from './errors/codes.js';

const seen = new Map();

export function resetIdempotency() {
  seen.clear();
}

// Wraps a handler so a repeated Idempotency-Key replays the first response.
export function withIdempotency(handler) {
  return async (req, res, params) => {
    const key = req.headers['idempotency-key'];
    if (!key) throw new HttpError(400, IDEMPOTENCY_KEY_REQUIRED, 'Idempotency-Key header is required');
    const cacheKey = `${req.method} ${req.url} ${key}`;
    if (seen.has(cacheKey)) {
      const { status, body } = seen.get(cacheKey);
      return json(res, status, body);
    }
    const capture = {
      statusCode: 200,
      setHeader() {},
      end(payload) {
        seen.set(cacheKey, { status: this.statusCode, body: JSON.parse(payload) });
        res.statusCode = this.statusCode;
        res.setHeader('content-type', 'application/json');
        res.end(payload);
      },
    };
    await handler(req, capture, params);
  };
}
