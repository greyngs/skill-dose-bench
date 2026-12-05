# @acme/retry

Retry async functions with delays and jitter. No dependencies.

```js
import { retry } from '@acme/retry';

const data = await retry(() => fetchJson(url), { attempts: 5, delay: 200 });
```

Options: `attempts` (default 3), `delay` in ms (default 100), `factor` (default 2), `jitter` (0–1, default 0),
`signal` (an `AbortSignal`).
