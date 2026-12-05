"""In-memory account records used by the CLI (stands in for the accounts database)."""

RECORDS = [
    {"id": 1, "name": "Ada", "plan": "pro"},
    {"id": 2, "name": "Grace", "plan": "free"},
    {"id": 3, "name": "Linus", "plan": "team"},
]


def all_records():
    return [dict(record) for record in RECORDS]
