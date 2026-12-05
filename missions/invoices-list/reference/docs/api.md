# billing-api endpoints

| Method | Path | Scope | Description |
|---|---|---|---|
| GET | `/customers` | | List customers (`offset`, `limit`) |
| GET | `/customers/:id` | | One customer |
| GET | `/customers/:id/invoices` | `invoices:read` | List a customer's invoices (`cursor`, `limit`) |
