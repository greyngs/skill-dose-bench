"""SQL for the sessions table."""


def create(conn, user_id, token, created_at):
    conn.execute(
        "INSERT INTO sessions (user_id, token, created_at) VALUES (?, ?, ?)",
        (user_id, token, created_at),
    )
    conn.commit()


def find(conn, token):
    return conn.execute("SELECT * FROM sessions WHERE token = ?", (token,)).fetchone()
