-- L3-BPC-SPEC-002 找回密码：一次性密码重置令牌表
-- 执行方式：mysql -u <user> -p <db> < migrations/016_create_password_reset_tokens.sql

CREATE TABLE IF NOT EXISTS `password_reset_tokens` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '所属用户ID',
  `token_hash` CHAR(64) NOT NULL COMMENT '重置令牌的 SHA-256 十六进制摘要，禁止存明文',
  `expires_at` DATETIME NOT NULL COMMENT '过期时间（UTC）',
  `used_at` DATETIME NULL DEFAULT NULL COMMENT '使用时间，NULL 表示未使用',
  `requested_ip` VARCHAR(45) NOT NULL DEFAULT '' COMMENT '申请来源IP，仅用于排障与滥用分析',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_password_reset_tokens_token_hash` (`token_hash`),
  KEY `idx_password_reset_tokens_user_id` (`user_id`, `created_at`),
  CONSTRAINT `fk_password_reset_tokens_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '一次性密码重置令牌表';
