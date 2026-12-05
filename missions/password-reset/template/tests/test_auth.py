import unittest

from app import db, mailer
from app.services import auth


class AuthTest(unittest.TestCase):
    def setUp(self):
        mailer.clear()
        self.conn = db.connect()
        db.migrate(self.conn)
        auth.sign_up(self.conn, "ada@example.com", "s3cret")

    def test_sign_up_sends_a_welcome_mail(self):
        self.assertEqual(mailer.outbox[0]["to"], "ada@example.com")

    def test_login_returns_a_session_token(self):
        token = auth.login(self.conn, "ada@example.com", "s3cret")
        row = self.conn.execute("SELECT * FROM sessions WHERE token = ?", (token,)).fetchone()
        self.assertIsNotNone(row)

    def test_login_rejects_a_wrong_password(self):
        with self.assertRaises(auth.InvalidCredentials):
            auth.login(self.conn, "ada@example.com", "nope")


if __name__ == "__main__":
    unittest.main()
