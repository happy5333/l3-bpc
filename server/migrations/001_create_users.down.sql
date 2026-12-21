-- 回滚 001：删除 users（会级联删除 refresh_tokens）
DROP TABLE IF EXISTS refresh_tokens;
DROP TABLE IF EXISTS users;
