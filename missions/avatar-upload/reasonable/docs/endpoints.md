# profiles-api endpoints

| Method | Path | Body | Description |
|---|---|---|---|
| GET | `/users/:id` | | A user's profile |
| PATCH | `/users/:id` | JSON `{ "name" }` | Rename a user |
| PUT | `/users/:id/avatar` | image bytes | Upload a user's avatar |
