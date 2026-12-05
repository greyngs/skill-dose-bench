# Database schema

| Table | Purpose |
|---|---|
| users | accounts (`email`, `password_hash`, `created_at`) |
| sessions | login sessions (`token`, `user_id`, `created_at`) |
| audit_log | audit trail (`event`, `user_id`, `detail`, `created_at` epoch ms) |
