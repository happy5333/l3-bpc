-- L3-BPC-SPEC-004 系统管理：角色与用户角色关联

CREATE TABLE IF NOT EXISTS `roles` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '角色主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `code` VARCHAR(50) NOT NULL COMMENT '角色编码，租户内唯一，创建后不可改',
  `name` VARCHAR(100) NOT NULL COMMENT '角色名称',
  `description` VARCHAR(500) NOT NULL DEFAULT '' COMMENT '角色描述',
  `is_built_in` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否内置角色',
  `status` VARCHAR(16) NOT NULL DEFAULT 'enabled' COMMENT '状态：enabled/disabled',
  `base_scope` VARCHAR(16) NOT NULL DEFAULT 'self' COMMENT '基础数据范围：self/org/subtree/all',
  `default_dimension_policy` VARCHAR(16) NOT NULL DEFAULT 'include' COMMENT '未配置维度默认策略：include/exclude',
  `config_version` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '权限配置乐观锁版本',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_roles_tenant_id_code` (`tenant_id`, `code`),
  UNIQUE KEY `uk_roles_tenant_id_id` (`tenant_id`, `id`),
  KEY `idx_roles_tenant_id_status` (`tenant_id`, `status`),
  CONSTRAINT `chk_roles_status` CHECK (`status` IN ('enabled', 'disabled')),
  CONSTRAINT `chk_roles_base_scope` CHECK (`base_scope` IN ('self', 'org', 'subtree', 'all')),
  CONSTRAINT `chk_roles_default_policy` CHECK (`default_dimension_policy` IN ('include', 'exclude')),
  CONSTRAINT `chk_roles_reserved_code` CHECK (
    `is_built_in` = 1 OR `code` NOT IN ('super_admin', 'budget_admin', 'approver', 'submitter')
  ),
  CONSTRAINT `fk_roles_tenant_id` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '角色表';

CREATE TABLE IF NOT EXISTS `user_roles` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '用户ID',
  `role_id` BIGINT UNSIGNED NOT NULL COMMENT '角色ID',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_roles_tenant_user_role` (`tenant_id`, `user_id`, `role_id`),
  KEY `idx_user_roles_tenant_role` (`tenant_id`, `role_id`),
  CONSTRAINT `fk_user_roles_user` FOREIGN KEY (`tenant_id`, `user_id`) REFERENCES `users` (`tenant_id`, `id`) ON DELETE CASCADE,
  CONSTRAINT `fk_user_roles_role` FOREIGN KEY (`tenant_id`, `role_id`) REFERENCES `roles` (`tenant_id`, `id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '用户角色关联表';
