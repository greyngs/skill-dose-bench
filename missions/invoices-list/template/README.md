# billing-api

Small WSGI service for customers and their invoices (sqlite, standard library only).

```bash
python3 -m app.server          # serves on :8000
python3 -m unittest discover -s tests -t .
```

Requests carry the caller's granted scopes in the `X-Scopes` header (comma separated), set by the gateway.
