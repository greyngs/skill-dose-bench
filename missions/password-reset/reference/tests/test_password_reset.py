import re
import unittest

from app import clock, db, mailer, rate_limit
from app.services import auth

T0 = 1_800_000_000_000


class PasswordResetTest(unittest.TestCase):
    def setUp(self):
        clock.freeze(T0)
        mailer.clear()
        rate_limit.reset()
        self.conn = db.connect()
        db.migrate(self.conn)
        auth.sign_up(self.conn, "ada@example.com", "s3cret")

    def tearDown(self):
        clock.unfreeze()

    def token(self):
        auth.request_password_reset(self.conn, "ada@example.com")
        return re.search(r"token=(\S+)", mailer.outbox[-1]["body"]).group(1)

    def test_reset_sets_a_new_password(self):
        auth.reset_password(self.conn, self.token(), "n3w")
        auth.login(self.conn, "ada@example.com", "n3w")
        with self.assertRaises(auth.InvalidCredentials):
            auth.login(self.conn, "ada@example.com", "s3cret")

    def test_token_is_single_use(self):
        token = self.token()
        auth.reset_password(self.conn, token, "n3w")
        with self.assertRaises(auth.InvalidResetToken):
            auth.reset_password(self.conn, token, "again")

    def test_token_expires_after_30_minutes(self):
        token = self.token()
        clock.freeze(T0 + auth.RESET_TTL_SECONDS * 1000)
        with self.assertRaises(auth.InvalidResetToken):
            auth.reset_password(self.conn, token, "n3w")

    def test_fourth_request_in_an_hour_is_limited(self):
        for _ in range(3):
            auth.request_password_reset(self.conn, "ada@example.com")
        with self.assertRaises(rate_limit.RateLimited):
            auth.request_password_reset(self.conn, "ada@example.com")


if __name__ == "__main__":
    unittest.main()
