# Database schema

## users

| Column | Type | Notes |
|---|---|---|
| id | INTEGER | primary key |
| email | TEXT | unique |
| password_hash | TEXT | sha256 hex |
| created_at | INTEGER | creation time |
| email_verified | INTEGER | 0 or 1 |
| last_login_at | INTEGER | last successful login, epoch ms (nullable) |

## sessions

| Column | Type | Notes |
|---|---|---|
| token | TEXT | primary key |
| user_id | INTEGER | references users.id |
| created_at | INTEGER | creation time |
