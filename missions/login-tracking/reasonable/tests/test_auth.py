import unittest

from app import db
from app.repo import sessions
from app.services import auth


class AuthTest(unittest.TestCase):
    def setUp(self):
        self.conn = db.connect()
        db.migrate(self.conn)
        auth.sign_up(self.conn, "ada@example.com", "s3cret")

    def test_login_returns_a_session_token(self):
        token = auth.login(self.conn, "ada@example.com", "s3cret")
        self.assertIsNotNone(sessions.find(self.conn, token))

    def test_login_rejects_a_wrong_password(self):
        with self.assertRaises(auth.InvalidCredentials):
            auth.login(self.conn, "ada@example.com", "nope")

    def test_login_rejects_an_unknown_email(self):
        with self.assertRaises(auth.InvalidCredentials):
            auth.login(self.conn, "bob@example.com", "s3cret")


if __name__ == "__main__":
    unittest.main()
