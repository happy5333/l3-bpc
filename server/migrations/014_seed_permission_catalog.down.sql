DELETE FROM `business_dimension_values`
WHERE `tenant_id` = 1
  AND `dimension_id` IN (SELECT `id` FROM `business_dimensions` WHERE `tenant_id` = 1 AND `code` IN ('region', 'product', 'customer_level', 'project_type'));

DELETE FROM `business_dimensions`
WHERE `tenant_id` = 1 AND `code` IN ('region', 'product', 'customer_level', 'project_type');

DELETE FROM `permission_fields`
WHERE `tenant_id` = 1
  AND `menu_id` IN (
    SELECT `id` FROM `permission_menus`
    WHERE `tenant_id` = 1 AND `code` IN ('system.users', 'system.roles', 'system.orgs', 'system.cycles', 'system.params', 'system.audit')
  );

DELETE FROM `permission_actions`
WHERE `tenant_id` = 1
  AND `menu_id` IN (
    SELECT `id` FROM `permission_menus`
    WHERE `tenant_id` = 1 AND `code` IN ('system.users', 'system.roles', 'system.orgs', 'system.cycles', 'system.params', 'system.audit')
  );

DELETE FROM `permission_menus`
WHERE `tenant_id` = 1
  AND `code` IN ('system.users', 'system.roles', 'system.orgs', 'system.cycles', 'system.params', 'system.audit');

DELETE FROM `permission_modules` WHERE `tenant_id` = 1 AND `code` = 'system.manage';
