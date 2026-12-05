---
name: exports-observability
description: Team conventions for instrumenting batch jobs in the exports service (metric names, labels, buckets, alert rules, dashboards). Use when adding metrics or alerts to a job.
---

# Exports observability conventions

New instrumentation must follow all of these rules. Older code such as `exports/cleanup.py` predates them.

1. **Duration.** Each job has a histogram `<service>_job_duration_seconds` (here `exports_job_duration_seconds`)
   with `buckets=metrics.JOB_BUCKETS`, observed once per run.
2. **Failures.** A counter `exports_job_failures_total` with a `stage` label set to the failing stage's function
   name (`extract`, `transform`, `upload`), incremented once per failed run. The error still propagates.
3. **Last success.** A gauge `exports_job_last_success_timestamp_seconds` set to the Unix time (seconds) when a run
   succeeds, and never touched by a failed run.
4. **Job label.** Every job metric carries `job="nightly_export"` (the job's scheduler name).
5. **Alerts.** Rules in `ops/alerts.yaml` always have `for: 15m` and a `severity` label: `page` for failures
   (on `exports_job_failures_total`), `ticket` for slowness (on `exports_job_duration_seconds`).
6. **Dashboards.** `docs/dashboards.md` gets a `## Nightly export` section with one table row per new metric.
