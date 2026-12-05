# Orders API endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/orders` | token | List all orders |
| GET | `/orders/:id` | token | Get one order |
| POST | `/orders/:id/cancel` | token | Cancel a pending order |
| POST | `/orders/:id/refund` | orders:write | Refund a paid order |
