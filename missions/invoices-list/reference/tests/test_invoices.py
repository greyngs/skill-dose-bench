import unittest

from app.app import create_app
from app.db import connect, seed
from tests.client import call

SCOPES = {"X-Scopes": "invoices:read"}


class InvoicesTest(unittest.TestCase):
    def setUp(self):
        conn = connect()
        seed(conn)
        self.app = create_app(conn)

    def test_lists_customer_invoices(self):
        status, body = call(self.app, "GET", "/customers/c-1/invoices", headers=SCOPES)
        self.assertEqual(status, 200)
        self.assertEqual([i["id"] for i in body["data"]], ["inv-1", "inv-2"])
        self.assertEqual(body["data"][0]["total"], {"amount_minor": 12500, "currency": "EUR"})
        self.assertIsNone(body["next_cursor"])

    def test_requires_scope(self):
        status, _ = call(self.app, "GET", "/customers/c-1/invoices")
        self.assertEqual(status, 403)

    def test_rejects_large_limit(self):
        status, body = call(self.app, "GET", "/customers/c-1/invoices", "limit=101", SCOPES)
        self.assertEqual((status, body["error"]["code"]), (422, "LIMIT_OUT_OF_RANGE"))


if __name__ == "__main__":
    unittest.main()
