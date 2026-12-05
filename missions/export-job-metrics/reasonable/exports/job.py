"""Nightly export job: extract → transform → upload."""
import logging
import time

from exports import metrics
from exports.stages import extract, transform, upload

log = logging.getLogger(__name__)

runs = metrics.counter("nightly_export_runs_total", "Nightly export runs by outcome", labels=("status",))
run_seconds = metrics.histogram("nightly_export_duration_seconds", "Nightly export duration")


def run_nightly_export(source, sink):
    """Runs the export and returns the number of rows uploaded. Any stage error propagates to the scheduler."""
    started = time.monotonic()
    try:
        rows = extract(source)
        warehouse_rows = transform(rows)
        count = upload(sink, warehouse_rows)
    except Exception:
        runs.labels(status="failure").inc()
        raise
    finally:
        run_seconds.observe(time.monotonic() - started)
    runs.labels(status="success").inc()
    log.info("uploaded %d rows", count)
    return count
