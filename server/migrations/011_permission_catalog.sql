-- L3-BPC-SPEC-005 角色权限配置：权限目录（模块 / 菜单 / 操作 / 字段）

CREATE TABLE IF NOT EXISTS `permission_modules` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '模块主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `code` VARCHAR(100) NOT NULL COMMENT '模块稳定编码',
  `name_key` VARCHAR(150) NOT NULL COMMENT '模块名称 i18n key',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '排序值',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_permission_modules_tenant_code` (`tenant_id`, `code`),
  UNIQUE KEY `uk_permission_modules_tenant_id_id` (`tenant_id`, `id`),
  CONSTRAINT `fk_permission_modules_tenant_id` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '权限模块目录表';

CREATE TABLE IF NOT EXISTS `permission_menus` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '菜单主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `module_id` BIGINT UNSIGNED NOT NULL COMMENT '所属模块ID',
  `code` VARCHAR(100) NOT NULL COMMENT '菜单稳定编码',
  `name_key` VARCHAR(150) NOT NULL COMMENT '菜单名称 i18n key',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '排序值',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_permission_menus_tenant_code` (`tenant_id`, `code`),
  UNIQUE KEY `uk_permission_menus_tenant_id_id` (`tenant_id`, `id`),
  KEY `idx_permission_menus_tenant_module` (`tenant_id`, `module_id`),
  CONSTRAINT `fk_permission_menus_module` FOREIGN KEY (`tenant_id`, `module_id`) REFERENCES `permission_modules` (`tenant_id`, `id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '权限菜单目录表';

CREATE TABLE IF NOT EXISTS `permission_actions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '操作主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `menu_id` BIGINT UNSIGNED NOT NULL COMMENT '所属菜单ID',
  `code` VARCHAR(100) NOT NULL COMMENT '操作权限码，租户内唯一',
  `name_key` VARCHAR(150) NOT NULL COMMENT '操作名称 i18n key',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '排序值',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_permission_actions_tenant_code` (`tenant_id`, `code`),
  UNIQUE KEY `uk_permission_actions_tenant_id_id` (`tenant_id`, `id`),
  KEY `idx_permission_actions_tenant_menu` (`tenant_id`, `menu_id`),
  CONSTRAINT `fk_permission_actions_menu` FOREIGN KEY (`tenant_id`, `menu_id`) REFERENCES `permission_menus` (`tenant_id`, `id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '权限操作目录表';

CREATE TABLE IF NOT EXISTS `permission_fields` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '字段主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `menu_id` BIGINT UNSIGNED NOT NULL COMMENT '所属菜单ID',
  `code` VARCHAR(100) NOT NULL COMMENT '字段稳定编码',
  `name_key` VARCHAR(150) NOT NULL COMMENT '字段名称 i18n key',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '排序值',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_permission_fields_tenant_menu_code` (`tenant_id`, `menu_id`, `code`),
  UNIQUE KEY `uk_permission_fields_tenant_id_id` (`tenant_id`, `id`),
  CONSTRAINT `fk_permission_fields_menu` FOREIGN KEY (`tenant_id`, `menu_id`) REFERENCES `permission_menus` (`tenant_id`, `id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '权限字段目录表';
