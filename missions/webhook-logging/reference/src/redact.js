// Removes personal data from an object before it leaves the service. Returns a new object.
const SENSITIVE = new Set(['email', 'card_last4', 'card_number', 'phone', 'name', 'address']);

export function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SENSITIVE.has(k) ? '[redacted]' : redact(v)]));
}
