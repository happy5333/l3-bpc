-- L3-BPC-SPEC-005 角色权限配置：角色操作授权与字段授权

CREATE TABLE IF NOT EXISTS `role_action_permissions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `role_id` BIGINT UNSIGNED NOT NULL COMMENT '角色ID',
  `action_id` BIGINT UNSIGNED NOT NULL COMMENT '操作ID',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_role_action_permissions_tenant_role_action` (`tenant_id`, `role_id`, `action_id`),
  KEY `idx_role_action_permissions_tenant_action` (`tenant_id`, `action_id`),
  CONSTRAINT `fk_role_action_permissions_role` FOREIGN KEY (`tenant_id`, `role_id`) REFERENCES `roles` (`tenant_id`, `id`),
  CONSTRAINT `fk_role_action_permissions_action` FOREIGN KEY (`tenant_id`, `action_id`) REFERENCES `permission_actions` (`tenant_id`, `id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '角色操作授权表';

CREATE TABLE IF NOT EXISTS `role_field_permissions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `role_id` BIGINT UNSIGNED NOT NULL COMMENT '角色ID',
  `field_id` BIGINT UNSIGNED NOT NULL COMMENT '字段ID',
  `can_view` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '可查看',
  `can_mask` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '可脱敏查看',
  `can_edit` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '可编辑',
  `can_export` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '可导出',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_role_field_permissions_tenant_role_field` (`tenant_id`, `role_id`, `field_id`),
  KEY `idx_role_field_permissions_tenant_field` (`tenant_id`, `field_id`),
  CONSTRAINT `chk_role_field_permissions_any` CHECK (
    `can_view` = 1 OR `can_mask` = 1 OR `can_edit` = 1 OR `can_export` = 1
  ),
  CONSTRAINT `chk_role_field_permissions_view` CHECK (
    `can_view` = 1 OR (`can_mask` = 0 AND `can_edit` = 0 AND `can_export` = 0)
  ),
  CONSTRAINT `chk_role_field_permissions_mask_edit` CHECK (NOT (`can_mask` = 1 AND `can_edit` = 1)),
  CONSTRAINT `fk_role_field_permissions_role` FOREIGN KEY (`tenant_id`, `role_id`) REFERENCES `roles` (`tenant_id`, `id`),
  CONSTRAINT `fk_role_field_permissions_field` FOREIGN KEY (`tenant_id`, `field_id`) REFERENCES `permission_fields` (`tenant_id`, `id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '角色字段授权表';
