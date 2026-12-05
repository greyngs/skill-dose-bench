// In-process metrics registry, scraped by Prometheus in production.
const counters = new Map();

export function inc(name, labels = {}, value = 1) {
  const key = JSON.stringify([name, Object.entries(labels).sort()]);
  const current = counters.get(key) ?? { name, labels, value: 0 };
  counters.set(key, { ...current, value: current.value + value });
}

export function snapshot() {
  return [...counters.values()];
}

export function resetMetrics() {
  counters.clear();
}
