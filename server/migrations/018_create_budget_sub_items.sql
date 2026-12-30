-- L3-BPC-SPEC-011 §4.1：预算明细子项表
-- 行项目 1-N 子项；编码租户内唯一、创建后不可改；被引用即锁定

CREATE TABLE IF NOT EXISTS `budget_sub_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '子项主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `line_template_id` BIGINT UNSIGNED NOT NULL COMMENT '所属行项目ID',
  `code` VARCHAR(50) NOT NULL COMMENT '子项编码，租户内唯一，创建后不可修改',
  `name` VARCHAR(100) NOT NULL COMMENT '子项名称，如住宿费',
  `unit` VARCHAR(20) NOT NULL COMMENT '计量单位：元/晚、元/次、元/天、元/人·月、元/月、元/年',
  `fill_mode` VARCHAR(16) NOT NULL DEFAULT 'pending' COMMENT '填报方式：standard标准控制/manual手工填报/pending待定',
  `dims` JSON NULL COMMENT '关联维度编码数组，如 ["REGION","RANK"]',
  `standard_id` BIGINT UNSIGNED NULL COMMENT '可选关联费用标准ID，仅standard模式必填',
  `required` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否必填子项：1是/0否',
  `in_total` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否参与行项目合计：1是/0否',
  `status` VARCHAR(16) NOT NULL DEFAULT 'enabled' COMMENT '状态：enabled启用/disabled停用',
  `referenced` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否被预算编制引用：1是/0否；被引用即锁定',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '列表排序值',
  `description` VARCHAR(500) NULL COMMENT '子项说明',
  `created_by` BIGINT UNSIGNED NULL COMMENT '创建人用户ID',
  `updated_by` BIGINT UNSIGNED NULL COMMENT '最后修改人用户ID',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_budget_sub_items_tenant_code` (`tenant_id`, `code`),
  UNIQUE KEY `uk_budget_sub_items_tenant_id` (`tenant_id`, `id`),
  KEY `idx_budget_sub_items_line` (`tenant_id`, `line_template_id`),
  KEY `idx_budget_sub_items_status` (`tenant_id`, `status`),
  CONSTRAINT `chk_budget_sub_items_fill_mode` CHECK (`fill_mode` IN ('standard','manual','pending')),
  CONSTRAINT `chk_budget_sub_items_status` CHECK (`status` IN ('enabled','disabled')),
  CONSTRAINT `chk_budget_sub_items_standard` CHECK ((`fill_mode` = 'standard' AND `standard_id` IS NOT NULL) OR (`fill_mode` != 'standard' AND `standard_id` IS NULL)),
  CONSTRAINT `fk_budget_sub_items_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_budget_sub_items_line` FOREIGN KEY (`line_template_id`) REFERENCES `budget_line_templates` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='预算明细子项';

-- L3-BPC-SPEC-011 §4.2：权限目录种子
INSERT INTO `permission_menus` (`tenant_id`, `module_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES (1, (SELECT `id` FROM `permission_modules` WHERE `tenant_id` = 1 AND `code` = 'master.data'), 'master.sub-items', 'permissionCatalog.menu.subItems', 20, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);

INSERT INTO `permission_actions` (`tenant_id`, `menu_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'subItem:read', 'permissionCatalog.action.subItemRead', 10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'subItem:create', 'permissionCatalog.action.subItemCreate', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'subItem:update', 'permissionCatalog.action.subItemUpdate', 30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'subItem:status', 'permissionCatalog.action.subItemStatus', 40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'subItem:delete', 'permissionCatalog.action.subItemDelete', 50, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);
