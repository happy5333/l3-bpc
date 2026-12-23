-- L3-BPC-SPEC-010 §5.1：预算行项目主数据表
-- 平铺列表（无层级）；编码租户内唯一、创建后不可改

CREATE TABLE IF NOT EXISTS `budget_line_templates` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '预算行项目主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `code` VARCHAR(50) NOT NULL COMMENT '预算行项目编码，租户内唯一，创建后不可修改',
  `name` VARCHAR(100) NOT NULL COMMENT '预算行项目名称，如差旅费',
  `budget_type` VARCHAR(16) NOT NULL COMMENT '预算类型：revenue收入/cost成本/salary工资/expense费用/stat统计',
  `status` VARCHAR(16) NOT NULL DEFAULT 'enabled' COMMENT '状态：enabled启用/disabled停用',
  `subject_code` VARCHAR(50) NULL COMMENT '可选关联财务科目编码，为预算vs实际取实际数预留',
  `description` VARCHAR(500) NULL COMMENT '预算行项目说明',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '列表排序值',
  `created_by` BIGINT UNSIGNED NULL COMMENT '创建人用户ID',
  `updated_by` BIGINT UNSIGNED NULL COMMENT '最后修改人用户ID',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_budget_line_templates_tenant_code` (`tenant_id`, `code`),
  UNIQUE KEY `uk_budget_line_templates_tenant_id` (`tenant_id`, `id`),
  KEY `idx_budget_line_templates_tenant_status` (`tenant_id`, `status`),
  KEY `idx_budget_line_templates_tenant_budget_type` (`tenant_id`, `budget_type`),
  CONSTRAINT `chk_budget_line_templates_budget_type` CHECK (`budget_type` IN ('revenue','cost','salary','expense','stat')),
  CONSTRAINT `chk_budget_line_templates_status` CHECK (`status` IN ('enabled','disabled')),
  CONSTRAINT `fk_budget_line_templates_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='预算行项目主数据';

-- L3-BPC-SPEC-010 §5.2：权限目录种子
INSERT INTO `permission_modules` (`tenant_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES (1, 'master.data', 'permissionCatalog.module.masterData', 20, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);

INSERT INTO `permission_menus` (`tenant_id`, `module_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES (1, (SELECT `id` FROM `permission_modules` WHERE `tenant_id` = 1 AND `code` = 'master.data'), 'master.line-templates', 'permissionCatalog.menu.lineTemplates', 10, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);

INSERT INTO `permission_actions` (`tenant_id`, `menu_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.line-templates'), 'lineTemplate:read', 'permissionCatalog.action.lineTemplateRead', 10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.line-templates'), 'lineTemplate:create', 'permissionCatalog.action.lineTemplateCreate', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.line-templates'), 'lineTemplate:update', 'permissionCatalog.action.lineTemplateUpdate', 30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.line-templates'), 'lineTemplate:status', 'permissionCatalog.action.lineTemplateStatus', 40, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);
