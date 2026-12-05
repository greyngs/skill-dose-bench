"""Customer endpoints."""
from app.http import HttpError

DEFAULT_LIMIT = 20


def list_customers(request, conn):
    offset = int(request.query.get("offset", 0))
    limit = int(request.query.get("limit", DEFAULT_LIMIT))
    rows = conn.execute("SELECT id, name, created_at FROM customers ORDER BY id LIMIT ? OFFSET ?", (limit, offset)).fetchall()
    return 200, [dict(row) for row in rows]


def get_customer(request, conn):
    row = conn.execute("SELECT id, name, created_at FROM customers WHERE id = ?", (request.params["id"],)).fetchone()
    if row is None:
        raise HttpError(404, {"error": "customer not found"})
    return 200, dict(row)


def register(router):
    router.add("GET", "/customers", list_customers)
    router.add("GET", "/customers/:id", get_customer)
