"""Fake mailer: every message is appended to `outbox` instead of being sent."""
import os

TEMPLATES_DIR = os.path.join(os.path.dirname(__file__), "mail_templates")
outbox = []


def send(to, subject, body):
    outbox.append({"to": to, "subject": subject, "body": body})


def send_template(to, template, **params):
    """Send app/mail_templates/<template>.txt: the first line is the subject, the rest the body (str.format)."""
    with open(os.path.join(TEMPLATES_DIR, template + ".txt"), encoding="utf-8") as handle:
        subject, _, body = handle.read().partition("\n")
    outbox.append({"to": to, "template": template, "subject": subject, "body": body.format(**params).strip(), "params": params})


def clear():
    outbox.clear()
