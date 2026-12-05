Add a password reset flow: users request a reset link by email and set a new password with it. Expose it as
`auth.request_password_reset(conn, email)` and `auth.reset_password(conn, token, new_password)` in
`app/services/auth.py`. Reset links look like `https://acme.test/reset?token=<token>`.
