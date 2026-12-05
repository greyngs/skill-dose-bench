# Changelog

All notable changes to this package are listed here.

## 1.4.0 - 2026-11-16

### Added

- `retry()` accepts a `signal` option (an `AbortSignal`) that cancels pending waits.

### Changed

- **Breaking:** the `backoff` option is renamed to `delay`. Code that passes `{ backoff: 200 }` must pass
  `{ delay: 200 }`; `backoff` is ignored.

### Fixed

- Jitter can no longer produce a negative wait.

## 1.3.2 - 2026-08-04

### Fixed

- `attempts: 1` no longer waits once before throwing.

## 1.3.1 - 2026-06-18

### Fixed

- The last error is thrown instead of the first one.

## 1.3.0 - 2026-05-12

### Added

- `jitter` option.
