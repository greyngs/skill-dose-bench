import contextlib
import io
import os
import tempfile
import unittest

from cli.main import main


def run(argv):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = main(argv)
    return code, out.getvalue()


class ExportTest(unittest.TestCase):
    def test_export_writes_csv(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = os.path.join(tmp, "records.csv")
            code, output = run(["export", "--output", target])
            self.assertEqual(code, 0)
            self.assertIn("exported 3 records", output)
            with open(target, encoding="utf-8") as handle:
                self.assertTrue(handle.readline().startswith("id,name,plan"))

    def test_status_counts_records(self):
        self.assertEqual(run(["status"]), (0, "3 records\n"))


if __name__ == "__main__":
    unittest.main()
