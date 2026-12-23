-- L3-BPC-SPEC-010 §9：回滚脚本

DELETE FROM `permission_actions`
 WHERE `tenant_id` = 1
   AND `code` IN ('lineTemplate:read', 'lineTemplate:create', 'lineTemplate:update', 'lineTemplate:status');

DELETE FROM `permission_menus`
 WHERE `tenant_id` = 1
   AND `code` = 'master.line-templates';

DELETE FROM `permission_modules`
 WHERE `tenant_id` = 1
   AND `code` = 'master.data';

DROP TABLE IF EXISTS `budget_line_templates`;
