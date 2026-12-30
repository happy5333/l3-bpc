DELETE FROM `permission_fields`
 WHERE `tenant_id` = 1
   AND `menu_id` IN (
     SELECT `id` FROM `permission_menus`
      WHERE `tenant_id` = 1
        AND `code` IN ('master.line-templates', 'master.sub-items')
   );
