-- L3-BPC-SPEC-012 回滚：删除预算维度维护

-- 先清理角色授权（外键依赖权限目录）
DELETE FROM `role_field_permissions`
 WHERE `tenant_id` = 1
   AND `field_id` IN (
     SELECT `id` FROM `permission_fields`
      WHERE `tenant_id` = 1
        AND `menu_id` IN (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions')
   );

DELETE FROM `role_action_permissions`
 WHERE `tenant_id` = 1
   AND `action_id` IN (
     SELECT `id` FROM `permission_actions`
      WHERE `tenant_id` = 1
        AND `menu_id` IN (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions')
   );

DELETE FROM `permission_fields`
 WHERE `tenant_id` = 1
   AND `menu_id` IN (SELECT `id` FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions');

DELETE FROM `permission_actions` WHERE `tenant_id` = 1 AND `code` IN ('dimension:read','dimension:create','dimension:update','dimension:status','dimension:delete');
DELETE FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.dimensions';

DROP TABLE IF EXISTS `budget_dimension_members`;
DROP TABLE IF EXISTS `budget_dimensions`;
