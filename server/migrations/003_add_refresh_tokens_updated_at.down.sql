-- 回滚 003：移除 refresh_tokens.updated_at
ALTER TABLE refresh_tokens
  DROP COLUMN updated_at;
