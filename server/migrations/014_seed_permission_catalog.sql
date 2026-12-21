-- L3-BPC-SPEC-005 角色权限配置：权限目录与业务维度目录种子
-- 模块/菜单/操作码以 L3-BPC-SPEC-004 附录 A 为唯一来源（1 模块 / 6 菜单 / 24 操作）

INSERT INTO `permission_modules` (`tenant_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES (1, 'system.manage', 'permissionCatalog.module.systemManage', 10, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);

INSERT INTO `permission_menus` (`tenant_id`, `module_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES
  (1, (SELECT `id` FROM `permission_modules` WHERE `tenant_id` = 1 AND `code` = 'system.manage'), 'system.users', 'permissionCatalog.menu.systemUsers', 10, 1),
  (1, (SELECT `id` FROM `permission_modules` WHERE `tenant_id` = 1 AND `code` = 'system.manage'), 'system.roles', 'permissionCatalog.menu.systemRoles', 20, 1),
  (1, (SELECT `id` FROM `permission_modules` WHERE `tenant_id` = 1 AND `code` = 'system.manage'), 'system.orgs', 'permissionCatalog.menu.systemOrgs', 30, 1),
  (1, (SELECT `id` FROM `permission_modules` WHERE `tenant_id` = 1 AND `code` = 'system.manage'), 'system.cycles', 'permissionCatalog.menu.systemCycles', 40, 1),
  (1, (SELECT `id` FROM `permission_modules` WHERE `tenant_id` = 1 AND `code` = 'system.manage'), 'system.params', 'permissionCatalog.menu.systemParams', 50, 1),
  (1, (SELECT `id` FROM `permission_modules` WHERE `tenant_id` = 1 AND `code` = 'system.manage'), 'system.audit', 'permissionCatalog.menu.systemAudit', 60, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);

INSERT INTO `permission_actions` (`tenant_id`, `menu_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.users'), 'user:read', 'permissionCatalog.action.userRead', 10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.users'), 'user:create', 'permissionCatalog.action.userCreate', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.users'), 'user:update', 'permissionCatalog.action.userUpdate', 30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.users'), 'user:reset-password', 'permissionCatalog.action.userResetPassword', 40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.roles'), 'role:read', 'permissionCatalog.action.roleRead', 10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.roles'), 'role:create', 'permissionCatalog.action.roleCreate', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.roles'), 'role:update', 'permissionCatalog.action.roleUpdate', 30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.roles'), 'role:delete', 'permissionCatalog.action.roleDelete', 40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.roles'), 'role:assign-perm', 'permissionCatalog.action.roleAssignPerm', 50, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.orgs'), 'org:read', 'permissionCatalog.action.orgRead', 10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.orgs'), 'org:create', 'permissionCatalog.action.orgCreate', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.orgs'), 'org:update', 'permissionCatalog.action.orgUpdate', 30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.orgs'), 'org:move', 'permissionCatalog.action.orgMove', 40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.orgs'), 'org:status', 'permissionCatalog.action.orgStatus', 50, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.orgs'), 'org:delete', 'permissionCatalog.action.orgDelete', 60, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.cycles'), 'cycle:read', 'permissionCatalog.action.cycleRead', 10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.cycles'), 'cycle:create', 'permissionCatalog.action.cycleCreate', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.cycles'), 'cycle:update', 'permissionCatalog.action.cycleUpdate', 30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.cycles'), 'cycle:delete', 'permissionCatalog.action.cycleDelete', 40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.cycles'), 'cycle:status', 'permissionCatalog.action.cycleStatus', 50, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.cycles'), 'cycle:set-current', 'permissionCatalog.action.cycleSetCurrent', 60, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.params'), 'param:read', 'permissionCatalog.action.paramRead', 10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.params'), 'param:update', 'permissionCatalog.action.paramUpdate', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.audit'), 'audit:read', 'permissionCatalog.action.auditRead', 10, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);

INSERT INTO `permission_fields` (`tenant_id`, `menu_id`, `code`, `name_key`, `sort_order`, `is_enabled`)
VALUES
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.users'), 'name', 'permissionCatalog.field.userName', 10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.users'), 'phone', 'permissionCatalog.field.userPhone', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.users'), 'id_card', 'permissionCatalog.field.userIdCard', 30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.users'), 'bank_account', 'permissionCatalog.field.userBankAccount', 40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.users'), 'organization', 'permissionCatalog.field.userOrganization', 50, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.users'), 'created_at', 'permissionCatalog.field.userCreatedAt', 60, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.roles'), 'name', 'permissionCatalog.field.roleName', 10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.roles'), 'code', 'permissionCatalog.field.roleCode', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.roles'), 'data_scope', 'permissionCatalog.field.roleDataScope', 30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.orgs'), 'name', 'permissionCatalog.field.orgName', 10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.orgs'), 'code', 'permissionCatalog.field.orgCode', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.orgs'), 'leader', 'permissionCatalog.field.orgLeader', 30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.orgs'), 'member_count', 'permissionCatalog.field.orgMemberCount', 40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.cycles'), 'name', 'permissionCatalog.field.cycleName', 10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.cycles'), 'code', 'permissionCatalog.field.cycleCode', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.cycles'), 'period', 'permissionCatalog.field.cyclePeriod', 30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.cycles'), 'status', 'permissionCatalog.field.cycleStatus', 40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.cycles'), 'is_current', 'permissionCatalog.field.cycleIsCurrent', 50, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.params'), 'param_group', 'permissionCatalog.field.paramGroup', 10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.params'), 'param_key', 'permissionCatalog.field.paramKey', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.params'), 'value', 'permissionCatalog.field.paramValue', 30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.params'), 'updated_at', 'permissionCatalog.field.paramUpdatedAt', 40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.audit'), 'actor', 'permissionCatalog.field.auditActor', 10, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.audit'), 'action', 'permissionCatalog.field.auditAction', 20, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.audit'), 'target', 'permissionCatalog.field.auditTarget', 30, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.audit'), 'result', 'permissionCatalog.field.auditResult', 40, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.audit'), 'ip', 'permissionCatalog.field.auditIp', 50, 1),
  (1, (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'system.audit'), 'created_at', 'permissionCatalog.field.auditCreatedAt', 60, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `sort_order` = VALUES(`sort_order`);

INSERT INTO `business_dimensions` (`tenant_id`, `code`, `name_key`, `description_key`, `sort_order`, `is_enabled`)
VALUES
  (1, 'region', 'permissionCatalog.dimension.region', 'permissionCatalog.dimension.region.desc', 10, 1),
  (1, 'product', 'permissionCatalog.dimension.product', 'permissionCatalog.dimension.product.desc', 20, 1),
  (1, 'customer_level', 'permissionCatalog.dimension.customerLevel', 'permissionCatalog.dimension.customerLevel.desc', 30, 1),
  (1, 'project_type', 'permissionCatalog.dimension.projectType', 'permissionCatalog.dimension.projectType.desc', 40, 1)
ON DUPLICATE KEY UPDATE `name_key` = VALUES(`name_key`), `description_key` = VALUES(`description_key`), `sort_order` = VALUES(`sort_order`);

INSERT INTO `business_dimension_values` (`tenant_id`, `dimension_id`, `code`, `label`, `sort_order`, `is_enabled`)
VALUES
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'region'), 'east', '华东区', 10, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'region'), 'north', '华北区', 20, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'region'), 'south', '华南区', 30, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'region'), 'southwest', '西南区', 40, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'region'), 'northwest', '西北区', 50, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'region'), 'northeast', '东北区', 60, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'region'), 'central', '华中区', 70, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'product'), 'hardware', '智能硬件', 10, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'product'), 'cloud', '云服务', 20, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'product'), 'saas', 'SaaS软件', 30, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'product'), 'support', '技术支持', 40, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'customer_level'), 'vip', 'VIP客户', 10, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'customer_level'), 'normal', '普通客户', 20, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'customer_level'), 'potential', '潜在客户', 30, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'customer_level'), 'churn', '流失客户', 40, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'project_type'), 'internal', '内部项目', 10, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'project_type'), 'external', '外部交付', 20, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'project_type'), 'rd', '研发项目', 30, 1),
  (1, (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` = 'project_type'), 'ops', '运维项目', 40, 1)
ON DUPLICATE KEY UPDATE `label` = VALUES(`label`), `sort_order` = VALUES(`sort_order`);
