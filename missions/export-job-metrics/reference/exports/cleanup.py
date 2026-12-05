"""Removes temporary export files older than a day."""
import os
import time

from exports import metrics

files_removed = metrics.counter("cleanup_files_removed_total", "Temporary export files removed")


def cleanup(directory, max_age_seconds=86400):
    cutoff = time.time() - max_age_seconds
    for name in os.listdir(directory):
        path = os.path.join(directory, name)
        if os.path.isfile(path) and os.path.getmtime(path) < cutoff:
            os.remove(path)
            files_removed.inc()
