# profiles-api endpoints

| Method | Path | Body | Description |
|---|---|---|---|
| GET | `/users/:id` | | A user's profile |
| PATCH | `/users/:id` | JSON `{ "name" }` | Rename a user |
| PUT | `/users/:id/avatar` | PNG or WebP bytes, max 2 MiB | Upload a user's avatar |
