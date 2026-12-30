-- L3-BPC-SPEC-012 补：预算行项目 / 预算明细子项 字段权限目录
-- code 与物理列名完全一致（code_naming.md §三）

-- 预算行项目
INSERT INTO `permission_fields` (`tenant_id`, `menu_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.line-templates'), 'code',         'permissionCatalog.field.lineTemplateCode',         10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.line-templates'), 'name',         'permissionCatalog.field.lineTemplateName',         20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.line-templates'), 'budget_type',  'permissionCatalog.field.lineTemplateBudgetType',   30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.line-templates'), 'subject_code', 'permissionCatalog.field.lineTemplateSubjectCode',  40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.line-templates'), 'enable_sub',   'permissionCatalog.field.lineTemplateEnableSub',    50, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.line-templates'), 'sort_order',   'permissionCatalog.field.lineTemplateSortOrder',    60, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.line-templates'), 'description',  'permissionCatalog.field.lineTemplateDescription',  70, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.line-templates'), 'status',       'permissionCatalog.field.lineTemplateStatus',       80, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);

-- 预算明细子项
INSERT INTO `permission_fields` (`tenant_id`, `menu_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'code',        'permissionCatalog.field.subItemCode',        10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'name',        'permissionCatalog.field.subItemName',        20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'unit',        'permissionCatalog.field.subItemUnit',        30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'fill_mode',   'permissionCatalog.field.subItemFillMode',    40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'dims',        'permissionCatalog.field.subItemDims',        50, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'standard_id', 'permissionCatalog.field.subItemStandardId',  60, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'required',    'permissionCatalog.field.subItemRequired',    70, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'in_total',    'permissionCatalog.field.subItemInTotal',     80, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'sort_order',  'permissionCatalog.field.subItemSortOrder',   90, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'description', 'permissionCatalog.field.subItemDescription', 100, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items'), 'status',      'permissionCatalog.field.subItemStatus',     110, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);
