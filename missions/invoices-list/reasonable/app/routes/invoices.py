"""Invoice endpoints."""
from app.http import HttpError

DEFAULT_LIMIT = 20


def list_customer_invoices(request, conn):
    customer_id = request.params["id"]
    if conn.execute("SELECT 1 FROM customers WHERE id = ?", (customer_id,)).fetchone() is None:
        raise HttpError(404, {"error": "customer not found"})
    offset = int(request.query.get("offset", 0))
    limit = min(int(request.query.get("limit", DEFAULT_LIMIT)), 100)
    rows = conn.execute(
        "SELECT id, number, status, total_cents, currency, issued_at FROM invoices WHERE customer_id = ? ORDER BY id LIMIT ? OFFSET ?",
        (customer_id, limit, offset),
    ).fetchall()
    return 200, [dict(row) for row in rows]


def register(router):
    router.add("GET", "/customers/:id/invoices", list_customer_invoices)
