-- L3-BPC-SPEC-004 系统管理：组织架构（邻接表 + 路径字段）

CREATE TABLE IF NOT EXISTS `organizations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '组织主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `parent_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '上级组织ID，根节点为空',
  `code` VARCHAR(50) NOT NULL COMMENT '组织编码，租户内唯一，不可改',
  `name` VARCHAR(100) NOT NULL COMMENT '组织名称',
  `type` VARCHAR(16) NOT NULL COMMENT '组织类型：company/department',
  `leader_user_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '负责人用户ID',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '同级排序值',
  `level` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '层级，根为1，最大10',
  `path` VARCHAR(500) NOT NULL COMMENT '路径，形如 /1/5/12/，含自身ID',
  `status` VARCHAR(16) NOT NULL DEFAULT 'enabled' COMMENT '状态：enabled/disabled',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_organizations_tenant_code` (`tenant_id`, `code`),
  UNIQUE KEY `uk_organizations_tenant_id` (`tenant_id`, `id`),
  KEY `idx_organizations_tenant_parent` (`tenant_id`, `parent_id`),
  KEY `idx_organizations_tenant_path` (`tenant_id`, `path`(191)),
  CONSTRAINT `chk_organizations_level` CHECK (`level` BETWEEN 1 AND 10),
  CONSTRAINT `chk_organizations_type` CHECK (`type` IN ('company', 'department')),
  CONSTRAINT `chk_organizations_status` CHECK (`status` IN ('enabled', 'disabled')),
  CONSTRAINT `fk_organizations_tenant_id` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_organizations_parent` FOREIGN KEY (`tenant_id`, `parent_id`) REFERENCES `organizations` (`tenant_id`, `id`),
  CONSTRAINT `fk_organizations_leader` FOREIGN KEY (`tenant_id`, `leader_user_id`) REFERENCES `users` (`tenant_id`, `id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '组织架构表';

ALTER TABLE `users`
  ADD CONSTRAINT `fk_users_organization_id` FOREIGN KEY (`tenant_id`, `organization_id`) REFERENCES `organizations` (`tenant_id`, `id`);
