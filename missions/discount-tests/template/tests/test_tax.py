import unittest
from decimal import Decimal

from pricing.tax import gross, vat


class TaxTest(unittest.TestCase):
    def test_standard_rate(self):
        self.assertEqual(vat(Decimal("100.00")), Decimal("21.00"))

    def test_reduced_rate(self):
        self.assertEqual(vat(Decimal("10.00"), "reduced"), Decimal("1.00"))

    def test_gross(self):
        self.assertEqual(gross(Decimal("10.00")), Decimal("12.10"))

    def test_unknown_rate(self):
        with self.assertRaises(ValueError):
            vat(Decimal("1.00"), "luxury")


if __name__ == "__main__":
    unittest.main()
