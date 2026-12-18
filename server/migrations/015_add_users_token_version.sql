ALTER TABLE users
  ADD COLUMN token_version INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '访问令牌版本号，递增即作废该用户已签发的全部 access token';
