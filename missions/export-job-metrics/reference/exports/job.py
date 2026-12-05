"""Nightly export job: extract → transform → upload."""
import logging
import time

from exports import metrics
from exports.stages import extract, transform, upload

log = logging.getLogger(__name__)
JOB_NAME = "nightly_export"

duration = metrics.histogram(
    "exports_job_duration_seconds", "Duration of a nightly export run", labels=("job",), buckets=metrics.JOB_BUCKETS,
)
failures = metrics.counter("exports_job_failures_total", "Failed nightly export runs by stage", labels=("job", "stage"))
last_success = metrics.gauge(
    "exports_job_last_success_timestamp_seconds", "Unix time of the last successful nightly export", labels=("job",),
)


def run_nightly_export(source, sink):
    """Runs the export and returns the number of rows uploaded. Any stage error propagates to the scheduler."""
    started = time.monotonic()
    stage = "extract"
    try:
        rows = extract(source)
        log.info("extracted %d orders", len(rows))
        stage = "transform"
        warehouse_rows = transform(rows)
        stage = "upload"
        count = upload(sink, warehouse_rows)
    except Exception:
        failures.labels(job=JOB_NAME, stage=stage).inc()
        raise
    finally:
        duration.labels(job=JOB_NAME).observe(time.monotonic() - started)
    last_success.labels(job=JOB_NAME).set(time.time())
    log.info("uploaded %d rows", count)
    return count
