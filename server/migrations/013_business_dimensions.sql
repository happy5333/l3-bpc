-- L3-BPC-SPEC-005 角色权限配置：业务维度目录与角色维度规则

CREATE TABLE IF NOT EXISTS `business_dimensions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '维度主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `code` VARCHAR(100) NOT NULL COMMENT '维度稳定编码',
  `name_key` VARCHAR(150) NOT NULL COMMENT '维度名称 i18n key',
  `description_key` VARCHAR(150) NOT NULL DEFAULT '' COMMENT '维度说明 i18n key',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '排序值',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_business_dimensions_tenant_code` (`tenant_id`, `code`),
  UNIQUE KEY `uk_business_dimensions_tenant_id_id` (`tenant_id`, `id`),
  CONSTRAINT `fk_business_dimensions_tenant_id` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '业务维度目录表';

CREATE TABLE IF NOT EXISTS `business_dimension_values` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '维度值主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `dimension_id` BIGINT UNSIGNED NOT NULL COMMENT '所属维度ID',
  `code` VARCHAR(100) NOT NULL COMMENT '维度值稳定编码',
  `label` VARCHAR(200) NOT NULL COMMENT '维度值显示名，属业务数据不参与翻译',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '排序值',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_business_dimension_values_tenant_dim_code` (`tenant_id`, `dimension_id`, `code`),
  UNIQUE KEY `uk_business_dimension_values_tenant_id_id` (`tenant_id`, `id`),
  KEY `idx_business_dimension_values_tenant_dim` (`tenant_id`, `dimension_id`),
  CONSTRAINT `fk_business_dimension_values_dimension` FOREIGN KEY (`tenant_id`, `dimension_id`) REFERENCES `business_dimensions` (`tenant_id`, `id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '业务维度值目录表';

CREATE TABLE IF NOT EXISTS `role_dimension_rules` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '规则主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `role_id` BIGINT UNSIGNED NOT NULL COMMENT '角色ID',
  `dimension_id` BIGINT UNSIGNED NOT NULL COMMENT '维度ID',
  `operator` VARCHAR(16) NOT NULL COMMENT '包含/排除：include/exclude',
  `selection_mode` VARCHAR(16) NOT NULL COMMENT '选择表达式：explicit/all/all_except',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_role_dimension_rules_tenant_role_dimension` (`tenant_id`, `role_id`, `dimension_id`),
  UNIQUE KEY `uk_role_dimension_rules_tenant_id_id` (`tenant_id`, `id`),
  CONSTRAINT `chk_role_dimension_rules_operator` CHECK (`operator` IN ('include', 'exclude')),
  CONSTRAINT `chk_role_dimension_rules_selection` CHECK (`selection_mode` IN ('explicit', 'all', 'all_except')),
  CONSTRAINT `fk_role_dimension_rules_role` FOREIGN KEY (`tenant_id`, `role_id`) REFERENCES `roles` (`tenant_id`, `id`),
  CONSTRAINT `fk_role_dimension_rules_dimension` FOREIGN KEY (`tenant_id`, `dimension_id`) REFERENCES `business_dimensions` (`tenant_id`, `id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '角色维度规则表';

CREATE TABLE IF NOT EXISTS `role_dimension_rule_values` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `rule_id` BIGINT UNSIGNED NOT NULL COMMENT '维度规则ID',
  `value_id` BIGINT UNSIGNED NOT NULL COMMENT '维度值ID',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_role_dimension_rule_values_tenant_rule_value` (`tenant_id`, `rule_id`, `value_id`),
  KEY `idx_role_dimension_rule_values_tenant_value` (`tenant_id`, `value_id`),
  CONSTRAINT `fk_role_dimension_rule_values_rule` FOREIGN KEY (`tenant_id`, `rule_id`) REFERENCES `role_dimension_rules` (`tenant_id`, `id`) ON DELETE CASCADE,
  CONSTRAINT `fk_role_dimension_rule_values_value` FOREIGN KEY (`tenant_id`, `value_id`) REFERENCES `business_dimension_values` (`tenant_id`, `id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '角色维度规则值表';
