-- L3-BPC-SPEC-011 回滚

DELETE FROM `permission_actions` WHERE `tenant_id` = 1 AND `code` IN ('subItem:read','subItem:create','subItem:update','subItem:status','subItem:delete');
DELETE FROM `permission_menus` WHERE `tenant_id` = 1 AND `code` = 'master.sub-items';

DROP TABLE IF EXISTS `budget_sub_items`;
