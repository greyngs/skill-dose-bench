// Object store (in-memory stand-in for the bucket used in production).
const objects = new Map();

export function put(key, buffer, contentType) {
  objects.set(key, { buffer, contentType });
  return key;
}

export function get(key) {
  return objects.get(key) ?? null;
}

export function keys() {
  return [...objects.keys()];
}

export function clear() {
  objects.clear();
}
