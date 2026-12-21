-- L3-BPC-SPEC-004 系统管理：内置角色种子（引导管理员由 scripts/seed-system.js 写入）

INSERT INTO `roles` (`tenant_id`, `code`, `name`, `description`, `is_built_in`, `status`, `base_scope`, `default_dimension_policy`, `config_version`)
VALUES
  (1, 'super_admin', '超级管理员', '系统内置角色，拥有全部权限，不可删除与禁用', 1, 'enabled', 'all', 'include', 1),
  (1, 'budget_admin', '预算管理员', '系统内置角色，负责预算周期与全局预算数据', 1, 'enabled', 'all', 'include', 1),
  (1, 'approver', '审批人', '系统内置角色，审批本组织及下级提交的单据', 1, 'enabled', 'subtree', 'include', 1),
  (1, 'submitter', '填报人', '系统内置角色，仅填报与查看本人数据', 1, 'enabled', 'self', 'include', 1)
ON DUPLICATE KEY UPDATE `updated_at` = `updated_at`;
