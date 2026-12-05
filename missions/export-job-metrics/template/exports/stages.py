"""The three stages of the nightly export."""


def extract(source):
    """Rows from the source system: dicts with id, total_cents and currency."""
    return list(source.fetch_orders())


def transform(rows):
    """Warehouse rows: amounts in major units, currency upper-cased. Bad rows raise ValueError."""
    out = []
    for row in rows:
        if not isinstance(row.get("total_cents"), int):
            raise ValueError("order %s has no integer total_cents" % row.get("id"))
        out.append({"order_id": row["id"], "total": row["total_cents"] / 100, "currency": row["currency"].upper()})
    return out


def upload(sink, rows):
    sink.write_batch("orders_daily", rows)
    return len(rows)
