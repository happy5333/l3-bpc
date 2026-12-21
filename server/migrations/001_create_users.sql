-- L3-BPC-SPEC-001 用户注册：users 表
-- 执行方式：mysql -u <user> -p <db> < migrations/001_create_users.sql

CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '用户主键',
  `email` VARCHAR(320) NOT NULL COMMENT '登录邮箱，统一小写存储',
  `password_hash` VARCHAR(100) NOT NULL COMMENT 'bcrypt 密码哈希，禁止存明文',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_email` (`email`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '用户表';
