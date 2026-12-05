# exports

Nightly export of order data to the warehouse (standard library only, Python 3.12+).

- `python3 -m unittest discover -s tests -t .` runs the tests.
- `exports.job.run_nightly_export(source, sink)` is called by the scheduler every night at 02:00 UTC.
- Metrics are kept in `exports.metrics.REGISTRY` and scraped by Prometheus; alert rules live in `ops/alerts.yaml`.
