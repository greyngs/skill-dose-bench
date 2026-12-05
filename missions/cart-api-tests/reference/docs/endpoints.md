# Cart API endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/products` | List the catalog |
| GET | `/products/:sku` | Get one product |
| POST | `/carts` | Create an empty cart (201) |
| GET | `/carts/:id` | Get a cart with its total |
| POST | `/carts/:id/items` | Add `{ sku, quantity }`; adding an existing sku increases its quantity (201) |
| PATCH | `/carts/:id/items/:sku` | Set `{ quantity }`; 0 removes the line |
| DELETE | `/carts/:id/items/:sku` | Remove a line (204) |
| POST | `/carts/:id/checkout` | Place the order; 409 if the cart is empty or already checked out |

Errors are `{ "error": { "code", "message" } }`: 404 for unknown carts or lines, 422 for an unknown sku or an
invalid quantity, 409 for a closed or empty cart.
