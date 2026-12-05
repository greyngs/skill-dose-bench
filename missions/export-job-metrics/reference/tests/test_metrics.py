import unittest

from exports import metrics
from exports.job import run_nightly_export
from tests.fakes import ListSource, MemorySink


class NightlyExportMetricsTest(unittest.TestCase):
    def setUp(self):
        metrics.REGISTRY.reset()

    def test_success_sets_last_success(self):
        run_nightly_export(ListSource([{"id": 1, "total_cents": 1, "currency": "eur"}]), MemorySink())
        gauge = metrics.REGISTRY.metrics["exports_job_last_success_timestamp_seconds"]
        self.assertEqual(len(gauge.samples), 1)

    def test_failure_counts_the_stage(self):
        with self.assertRaises(ValueError):
            run_nightly_export(ListSource([{"id": 1, "total_cents": None, "currency": "eur"}]), MemorySink())
        counter = metrics.REGISTRY.metrics["exports_job_failures_total"]
        self.assertEqual(counter.samples, {(("job", "nightly_export"), ("stage", "transform")): 1})


if __name__ == "__main__":
    unittest.main()
