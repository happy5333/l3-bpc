-- L3-BPC-SPEC-012 主数据 — 预算维度维护
-- 维度 1-N 成员；维度编码租户内唯一且创建后不可改；层级维度最多两层
-- 字段 code 与物理列名一致性见 code_naming.md §二.3：维度表用 code/name，成员表用 member_code/member_name

CREATE TABLE IF NOT EXISTS `budget_dimensions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '维度主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `code` VARCHAR(30) NOT NULL COMMENT '维度编码，租户内唯一，创建后不可修改',
  `name` VARCHAR(50) NOT NULL COMMENT '维度名称，如地区、职级',
  `has_level` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否有层级：1支持上下级/0单层',
  `note` VARCHAR(200) NULL COMMENT '维度说明',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '列表排序值',
  `created_by` BIGINT UNSIGNED NULL COMMENT '创建人用户ID',
  `updated_by` BIGINT UNSIGNED NULL COMMENT '最后修改人用户ID',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_budget_dimensions_tenant_code` (`tenant_id`, `code`),
  UNIQUE KEY `uk_budget_dimensions_tenant_id` (`tenant_id`, `id`),
  CONSTRAINT `chk_budget_dimensions_code` CHECK (REGEXP_LIKE(`code`, '^[A-Z][A-Z0-9_]{1,29}$')),
  CONSTRAINT `fk_budget_dimensions_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='预算维度库';

CREATE TABLE IF NOT EXISTS `budget_dimension_members` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '成员主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `dimension_id` BIGINT UNSIGNED NOT NULL COMMENT '所属维度ID',
  `member_code` VARCHAR(50) NOT NULL COMMENT '成员编码，维度内唯一，创建后不可修改',
  `member_name` VARCHAR(100) NOT NULL COMMENT '成员名称，如华东、P5',
  `parent_id` BIGINT UNSIGNED NULL COMMENT '上级成员ID，仅层级维度使用，只允许挂顶级成员',
  `status` VARCHAR(16) NOT NULL DEFAULT 'enabled' COMMENT '状态：enabled启用/disabled停用',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '列表排序值',
  `created_by` BIGINT UNSIGNED NULL COMMENT '创建人用户ID',
  `updated_by` BIGINT UNSIGNED NULL COMMENT '最后修改人用户ID',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_budget_dimension_members_tenant_dim_code` (`tenant_id`, `dimension_id`, `member_code`),
  UNIQUE KEY `uk_budget_dimension_members_tenant_id` (`tenant_id`, `id`),
  KEY `idx_budget_dimension_members_parent` (`tenant_id`, `parent_id`),
  KEY `idx_budget_dimension_members_status` (`tenant_id`, `status`),
  CONSTRAINT `chk_budget_dimension_members_status` CHECK (`status` IN ('enabled','disabled')),
  CONSTRAINT `fk_budget_dimension_members_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_budget_dimension_members_dimension` FOREIGN KEY (`dimension_id`) REFERENCES `budget_dimensions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_budget_dimension_members_parent` FOREIGN KEY (`parent_id`) REFERENCES `budget_dimension_members` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='预算维度成员';

-- 权限菜单
INSERT INTO `permission_menus` (`tenant_id`, `module_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES (1, (SELECT `id` FROM `permission_modules` WHERE `tenant_id` = 1 AND `code` = 'master.data'), 'master.dimensions', 'permissionCatalog.menu.dimensions', 30, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);

-- 权限点
INSERT INTO `permission_actions` (`tenant_id`, `menu_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions'), 'dimension:read',   'permissionCatalog.action.dimensionRead',   10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions'), 'dimension:create', 'permissionCatalog.action.dimensionCreate', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions'), 'dimension:update', 'permissionCatalog.action.dimensionUpdate', 30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions'), 'dimension:status', 'permissionCatalog.action.dimensionStatus', 40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions'), 'dimension:delete', 'permissionCatalog.action.dimensionDelete', 50, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);

-- 字段权限目录（code 与物理列名完全一致）
INSERT INTO `permission_fields` (`tenant_id`, `menu_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions'), 'code',        'permissionCatalog.field.dimensionCode',         10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions'), 'name',        'permissionCatalog.field.dimensionName',         20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions'), 'has_level',   'permissionCatalog.field.dimensionHasLevel',     30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions'), 'note',        'permissionCatalog.field.dimensionNote',         40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions'), 'member_code', 'permissionCatalog.field.dimensionMemberCode',   50, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions'), 'member_name', 'permissionCatalog.field.dimensionMemberName',   60, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions'), 'parent_id',   'permissionCatalog.field.dimensionParentId',     70, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions'), 'status',      'permissionCatalog.field.dimensionMemberStatus', 80, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);

-- 内置维度（与原型一致，保证存量子项 dims 编码可解析）
INSERT INTO `budget_dimensions` (`id`, `tenant_id`, `code`, `name`, `has_level`, `note`, `sort_order`)
VALUES
  (1, 1, 'REGION', '地区',     1, '按地理区域划分，支持两级', 10),
  (2, 1, 'RANK',   '职级',     0, '员工职级 P3-P9',           20),
  (3, 1, 'CITY',   '城市等级', 0, '城市分级，用于差旅标准',   30),
  (4, 1, 'DEPT',   '部门',     1, '组织部门，支持两级',       40),
  (5, 1, 'POST',   '岗位',     0, '岗位类别',                 50),
  (6, 1, 'CAT',    '费用类别', 0, '费用归集类别',             60)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `has_level` = VALUES(`has_level`), `note` = VALUES(`note`), `sort_order` = VALUES(`sort_order`);

-- 内置成员：地区（两级）
INSERT INTO `budget_dimension_members` (`id`, `tenant_id`, `dimension_id`, `member_code`, `member_name`, `parent_id`, `status`, `sort_order`)
VALUES
  (1, 1, 1, 'REG-01',   '华东', NULL, 'enabled', 10),
  (2, 1, 1, 'REG-0101', '上海', 1,    'enabled', 11),
  (3, 1, 1, 'REG-0102', '杭州', 1,    'enabled', 12),
  (4, 1, 1, 'REG-0103', '南京', 1,    'enabled', 13),
  (5, 1, 1, 'REG-02',   '华南', NULL, 'enabled', 20),
  (6, 1, 1, 'REG-0201', '广州', 5,    'enabled', 21),
  (7, 1, 1, 'REG-0202', '深圳', 5,    'enabled', 22)
ON DUPLICATE KEY UPDATE `member_name` = VALUES(`member_name`), `parent_id` = VALUES(`parent_id`), `sort_order` = VALUES(`sort_order`);

-- 内置成员：职级
INSERT INTO `budget_dimension_members` (`id`, `tenant_id`, `dimension_id`, `member_code`, `member_name`, `parent_id`, `status`, `sort_order`)
VALUES
  (8,  1, 2, 'RANK-P3', 'P3', NULL, 'enabled', 10),
  (9,  1, 2, 'RANK-P4', 'P4', NULL, 'enabled', 20),
  (10, 1, 2, 'RANK-P5', 'P5', NULL, 'enabled', 30),
  (11, 1, 2, 'RANK-P6', 'P6', NULL, 'enabled', 40),
  (12, 1, 2, 'RANK-P7', 'P7', NULL, 'enabled', 50),
  (13, 1, 2, 'RANK-P8', 'P8', NULL, 'enabled', 60),
  (14, 1, 2, 'RANK-P9', 'P9', NULL, 'enabled', 70)
ON DUPLICATE KEY UPDATE `member_name` = VALUES(`member_name`), `sort_order` = VALUES(`sort_order`);

-- 内置成员：城市等级
INSERT INTO `budget_dimension_members` (`id`, `tenant_id`, `dimension_id`, `member_code`, `member_name`, `parent_id`, `status`, `sort_order`)
VALUES
  (15, 1, 3, 'CITY-01', '一线城市', NULL, 'enabled', 10),
  (16, 1, 3, 'CITY-02', '新一线',   NULL, 'enabled', 20),
  (17, 1, 3, 'CITY-03', '二三线',   NULL, 'enabled', 30),
  (18, 1, 3, 'CITY-04', '其他',     NULL, 'enabled', 40)
ON DUPLICATE KEY UPDATE `member_name` = VALUES(`member_name`), `sort_order` = VALUES(`sort_order`);

-- 内置成员：部门（两级）
INSERT INTO `budget_dimension_members` (`id`, `tenant_id`, `dimension_id`, `member_code`, `member_name`, `parent_id`, `status`, `sort_order`)
VALUES
  (19, 1, 4, 'DEPT-01',   '财务中心',     NULL, 'enabled', 10),
  (20, 1, 4, 'DEPT-0101', '财务核算部',   19,   'enabled', 11),
  (21, 1, 4, 'DEPT-02',   '人力资源中心', NULL, 'enabled', 20),
  (22, 1, 4, 'DEPT-0201', '薪酬福利组',   21,   'enabled', 21),
  (23, 1, 4, 'DEPT-03',   '市场营销中心', NULL, 'enabled', 30),
  (24, 1, 4, 'DEPT-04',   '客房部',       NULL, 'enabled', 40)
ON DUPLICATE KEY UPDATE `member_name` = VALUES(`member_name`), `parent_id` = VALUES(`parent_id`), `sort_order` = VALUES(`sort_order`);

-- 内置成员：岗位
INSERT INTO `budget_dimension_members` (`id`, `tenant_id`, `dimension_id`, `member_code`, `member_name`, `parent_id`, `status`, `sort_order`)
VALUES
  (25, 1, 5, 'POST-01', '财务总监', NULL, 'enabled', 10),
  (26, 1, 5, 'POST-02', '预算主管', NULL, 'enabled', 20),
  (27, 1, 5, 'POST-03', '预算专员', NULL, 'enabled', 30),
  (28, 1, 5, 'POST-04', '销售岗',   NULL, 'enabled', 40),
  (29, 1, 5, 'POST-05', '后台岗',   NULL, 'enabled', 50),
  (30, 1, 5, 'POST-06', '管理岗',   NULL, 'enabled', 60)
ON DUPLICATE KEY UPDATE `member_name` = VALUES(`member_name`), `sort_order` = VALUES(`sort_order`);

-- 内置成员：费用类别
INSERT INTO `budget_dimension_members` (`id`, `tenant_id`, `dimension_id`, `member_code`, `member_name`, `parent_id`, `status`, `sort_order`)
VALUES
  (31, 1, 6, 'CAT-01', '住宿', NULL, 'enabled', 10),
  (32, 1, 6, 'CAT-02', '交通', NULL, 'enabled', 20),
  (33, 1, 6, 'CAT-03', '餐饮', NULL, 'enabled', 30),
  (34, 1, 6, 'CAT-04', '洗衣', NULL, 'enabled', 40),
  (35, 1, 6, 'CAT-05', '办公', NULL, 'enabled', 50)
ON DUPLICATE KEY UPDATE `member_name` = VALUES(`member_name`), `sort_order` = VALUES(`sort_order`);
