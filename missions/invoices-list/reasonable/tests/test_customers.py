import unittest

from app.app import create_app
from app.db import connect, seed
from tests.client import call


class CustomersTest(unittest.TestCase):
    def setUp(self):
        conn = connect()
        seed(conn)
        self.app = create_app(conn)

    def test_lists_customers(self):
        status, body = call(self.app, "GET", "/customers")
        self.assertEqual(status, 200)
        self.assertEqual([c["id"] for c in body], ["c-1", "c-2", "c-3"])

    def test_offset_and_limit(self):
        _, body = call(self.app, "GET", "/customers", "offset=1&limit=1")
        self.assertEqual([c["id"] for c in body], ["c-2"])

    def test_unknown_customer(self):
        status, _ = call(self.app, "GET", "/customers/nope")
        self.assertEqual(status, 404)


if __name__ == "__main__":
    unittest.main()
