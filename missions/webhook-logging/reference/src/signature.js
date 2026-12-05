import crypto from 'node:crypto';

// The provider signs the raw body with HMAC-SHA256 and sends the hex digest in `x-signature`.
export function sign(body, secret) {
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

export function verify(body, signature, secret) {
  const expected = Buffer.from(sign(body, secret), 'hex');
  const given = Buffer.from(String(signature ?? ''), 'hex');
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}
