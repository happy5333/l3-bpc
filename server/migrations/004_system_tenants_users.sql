-- L3-BPC-SPEC-004 系统管理：租户锚点与 users 扩展
-- 执行方式：node scripts/migrate.js up

CREATE TABLE IF NOT EXISTS `tenants` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '租户主键',
  `code` VARCHAR(50) NOT NULL COMMENT '租户编码，全局唯一',
  `name` VARCHAR(100) NOT NULL COMMENT '租户名称',
  `status` VARCHAR(16) NOT NULL DEFAULT 'enabled' COMMENT '状态：enabled/disabled',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_tenants_code` (`code`),
  CONSTRAINT `chk_tenants_status` CHECK (`status` IN ('enabled', 'disabled'))
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '租户表（本期仅默认租户）';

INSERT INTO `tenants` (`id`, `code`, `name`, `status`)
VALUES (1, 'default', '默认租户', 'enabled')
ON DUPLICATE KEY UPDATE `code` = `code`;

ALTER TABLE `users`
  ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '所属租户ID' AFTER `id`,
  ADD COLUMN `display_name` VARCHAR(50) NOT NULL DEFAULT '' COMMENT '显示名，接口层必填' AFTER `password_hash`,
  ADD COLUMN `organization_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '所属组织ID，可空' AFTER `display_name`,
  ADD COLUMN `status` VARCHAR(16) NOT NULL DEFAULT 'enabled' COMMENT '状态：enabled/disabled' AFTER `organization_id`,
  ADD COLUMN `last_login_at` DATETIME NULL DEFAULT NULL COMMENT '最后登录成功时间' AFTER `status`,
  ADD COLUMN `auth_provider` VARCHAR(32) NOT NULL DEFAULT 'local' COMMENT '认证来源，扩展接缝' AFTER `last_login_at`,
  ADD COLUMN `external_subject` VARCHAR(191) NULL DEFAULT NULL COMMENT '外部身份标识，扩展接缝' AFTER `auth_provider`,
  ADD UNIQUE KEY `uk_users_tenant_id_id` (`tenant_id`, `id`),
  ADD KEY `idx_users_tenant_status` (`tenant_id`, `status`),
  ADD KEY `idx_users_tenant_org` (`tenant_id`, `organization_id`),
  ADD CONSTRAINT `chk_users_status` CHECK (`status` IN ('enabled', 'disabled')),
  ADD CONSTRAINT `fk_users_tenant_id` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`);
