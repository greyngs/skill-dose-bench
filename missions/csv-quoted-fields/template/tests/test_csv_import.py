import unittest

from importer.csv_import import import_products, parse_line


class CsvImportTest(unittest.TestCase):
    def test_parses_simple_lines(self):
        self.assertEqual(parse_line("SKU-1,Mug,12.00"), ["SKU-1", "Mug", "12.00"])

    def test_imports_products_by_header(self):
        rows = import_products("sku,name,price\nSKU-1,Mug,12.00\n\nSKU-2,Pen,3.50\n")
        self.assertEqual(rows[1], {"sku": "SKU-2", "name": "Pen", "price": "3.50"})

    def test_rejects_a_short_line(self):
        with self.assertRaises(ValueError):
            import_products("sku,name,price\nSKU-1,Mug\n")


if __name__ == "__main__":
    unittest.main()
