# Dashboards

Grafana dashboards for the exports service.

## Host

| Panel | Query |
|---|---|
| Free disk | `node_filesystem_avail_bytes{mountpoint="/var/exports"}` |
| Temp files removed | `rate(cleanup_files_removed_total[1h])` |

## Nightly export

| Panel | Query |
|---|---|
| Run duration | `exports_job_duration_seconds_sum{job="nightly_export"}` |
| Failures by stage | `increase(exports_job_failures_total{job="nightly_export"}[1d])` |
| Hours since last success | `(time() - exports_job_last_success_timestamp_seconds{job="nightly_export"}) / 3600` |
