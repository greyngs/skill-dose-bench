const sleep = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(signal.reason);
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => {
    clearTimeout(timer);
    reject(signal.reason);
  }, { once: true });
});

// Calls `fn` until it resolves or `attempts` calls have failed. Waits delay * factor^n between calls.
export async function retry(fn, { attempts = 3, delay = 100, factor = 2, jitter = 0, signal } = {}) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error;
      if (attempt === attempts - 1) break;
      const base = delay * factor ** attempt;
      await sleep(Math.max(0, base + base * jitter * (Math.random() * 2 - 1)), signal);
    }
  }
  throw lastError;
}
