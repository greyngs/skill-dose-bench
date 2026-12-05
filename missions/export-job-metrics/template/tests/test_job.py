import unittest

from exports.job import run_nightly_export
from tests.fakes import ListSource, MemorySink


class NightlyExportTest(unittest.TestCase):
    def test_uploads_transformed_rows(self):
        sink = MemorySink()
        count = run_nightly_export(ListSource([{"id": 1, "total_cents": 1250, "currency": "eur"}]), sink)
        self.assertEqual(count, 1)
        self.assertEqual(sink.batches, [("orders_daily", [{"order_id": 1, "total": 12.5, "currency": "EUR"}])])

    def test_bad_row_raises(self):
        with self.assertRaises(ValueError):
            run_nightly_export(ListSource([{"id": 2, "total_cents": None, "currency": "eur"}]), MemorySink())


if __name__ == "__main__":
    unittest.main()
