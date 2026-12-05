"""Nightly export job: extract → transform → upload."""
import logging

from exports.stages import extract, transform, upload

log = logging.getLogger(__name__)


def run_nightly_export(source, sink):
    """Runs the export and returns the number of rows uploaded. Any stage error propagates to the scheduler."""
    rows = extract(source)
    log.info("extracted %d orders", len(rows))
    warehouse_rows = transform(rows)
    count = upload(sink, warehouse_rows)
    log.info("uploaded %d rows", count)
    return count
