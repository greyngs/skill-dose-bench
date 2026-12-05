"""Fake mailer: every message is appended to `outbox` instead of being sent."""
outbox = []


def send(to, subject, body):
    outbox.append({"to": to, "subject": subject, "body": body})


def clear():
    outbox.clear()
