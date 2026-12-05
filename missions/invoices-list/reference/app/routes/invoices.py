"""Invoice endpoints."""
import base64
from datetime import datetime, timezone

from app.auth import require_scope
from app.http import HttpError

DEFAULT_LIMIT = 25
MAX_LIMIT = 100


def encode_cursor(invoice_id):
    return base64.urlsafe_b64encode(invoice_id.encode("utf-8")).decode("ascii")


def decode_cursor(cursor):
    try:
        return base64.urlsafe_b64decode(cursor.encode("ascii")).decode("utf-8")
    except ValueError as error:
        raise HttpError(422, {"error": {"code": "INVALID_CURSOR", "message": "cursor is not valid"}}) from error


def parse_limit(raw):
    try:
        limit = int(raw)
    except (TypeError, ValueError) as error:
        raise HttpError(422, {"error": {"code": "INVALID_LIMIT", "message": "limit must be an integer"}}) from error
    if limit < 1 or limit > MAX_LIMIT:
        raise HttpError(422, {"error": {"code": "LIMIT_OUT_OF_RANGE", "message": f"limit must be between 1 and {MAX_LIMIT}"}})
    return limit


def serialize(row):
    return {
        "id": row["id"],
        "number": row["number"],
        "status": row["status"],
        "total": {"amount_minor": row["total_cents"], "currency": row["currency"]},
        "issued_at": datetime.fromtimestamp(row["issued_at"], tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


@require_scope("invoices:read")
def list_customer_invoices(request, conn):
    customer_id = request.params["id"]
    if conn.execute("SELECT 1 FROM customers WHERE id = ?", (customer_id,)).fetchone() is None:
        raise HttpError(404, {"error": {"code": "CUSTOMER_NOT_FOUND", "message": "customer not found"}})
    limit = parse_limit(request.query.get("limit", DEFAULT_LIMIT))
    after = decode_cursor(request.query["cursor"]) if "cursor" in request.query else ""
    rows = conn.execute(
        "SELECT * FROM invoices WHERE customer_id = ? AND id > ? ORDER BY id LIMIT ?",
        (customer_id, after, limit + 1),
    ).fetchall()
    page = rows[:limit]
    next_cursor = encode_cursor(page[-1]["id"]) if len(rows) > limit else None
    return 200, {"data": [serialize(row) for row in page], "next_cursor": next_cursor}


def register(router):
    router.add("GET", "/customers/:id/invoices", list_customer_invoices)
