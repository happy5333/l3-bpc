DELETE FROM `roles`
WHERE `tenant_id` = 1
  AND `is_built_in` = 1
  AND `code` IN ('super_admin', 'budget_admin', 'approver', 'submitter');
