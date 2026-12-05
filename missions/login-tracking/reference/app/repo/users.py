"""SQL for the users table."""


def create(conn, email, password_hash, created_at):
    cursor = conn.execute(
        "INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)",
        (email, password_hash, created_at),
    )
    conn.commit()
    return cursor.lastrowid


def get_by_email(conn, email):
    return conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()


def get(conn, user_id):
    return conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()


def mark_email_verified(conn, user_id):
    conn.execute("UPDATE users SET email_verified = 1 WHERE id = ?", (user_id,))
    conn.commit()


def record_login(conn, user_id, at_ms):
    conn.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (at_ms, user_id))
    conn.commit()
