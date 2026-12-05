# Dashboards

Grafana dashboards for the exports service.

## Host

| Panel | Query |
|---|---|
| Free disk | `node_filesystem_avail_bytes{mountpoint="/var/exports"}` |
| Temp files removed | `rate(cleanup_files_removed_total[1h])` |
