-- depends: 0003
-- up
ALTER TABLE users ADD COLUMN last_login_at INTEGER;
-- down
ALTER TABLE users DROP COLUMN last_login_at;
