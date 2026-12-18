-- 回滚 015：移除 users.token_version
ALTER TABLE users
  DROP COLUMN token_version;
