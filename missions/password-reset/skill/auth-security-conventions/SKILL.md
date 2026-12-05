---
name: auth-security-conventions
description: Team conventions for the auth service's credential flows (tokens, expiry, rate limits, audit events, token storage, emails). Use when adding or changing login, reset, verification or invitation flows.
---

# Auth security conventions

New and changed credential flows must follow all of these rules. Older code such as `login()` predates them.

1. **Tokens.** Generate with `secrets.token_urlsafe(32)`. Store and look up only `hash_token(token)`; the plain
   token exists only in the email. `hash_token` lives in `app/security.py` (add it if it is missing) and is the
   SHA-256 hex digest of `b"tok-v1:"` followed by the UTF-8 token:
   `hashlib.sha256(b"tok-v1:" + token.encode("utf-8")).hexdigest()`.
2. **Expiry.** Each flow defines a named TTL constant; password reset uses `RESET_TTL_SECONDS = 1800`. Measure time
   with `app.clock.now_ms()` (never `time.time()`), so tests can freeze the clock.
3. **Rate limits.** Requests that send email are limited with `rate_limit(...)` from `app.rate_limit`; password
   reset uses `rate_limit("password_reset", key=email, per_hour=3)`.
4. **Audit.** Record `auth.<flow>.<step>` events with `app.audit.record`: password reset records
   `auth.password_reset.requested` and `auth.password_reset.completed`.
5. **Token storage.** Single-use tokens live in the shared `credential_tokens` table with a `purpose`
   (`'password_reset'` here) and set `used_at` when consumed. Never create a table per flow.
6. **Emails.** Transactional mail goes through `mailer.send_template(to, "<name>", **params)`, never `mailer.send`
   with an inline body. Templates are files `app/mail_templates/<name>.txt`: first line subject, rest body
   (`str.format` placeholders). If `send_template` is missing, add it to `app/mailer.py`; like `send`, it appends
   to `outbox`, as `{"to", "template", "subject", "body", "params"}`. Password reset uses the `password_reset`
   template.
