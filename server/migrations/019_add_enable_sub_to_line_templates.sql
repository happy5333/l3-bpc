-- L3-BPC-SPEC-012：预算行项目加「启用明细子项」开关
-- 开启后该行项目才在「预算明细子项」左侧树中可见
ALTER TABLE budget_line_templates
  ADD COLUMN enable_sub TINYINT(1) NOT NULL DEFAULT 0
  COMMENT '是否启用明细子项：1=启用（在子项页可见并可配置子项），0=禁用'
  AFTER status;

-- 已有子项的行项目自动开启，避免出现"已有子项但树中不可见"
UPDATE budget_line_templates lt
   SET enable_sub = 1
 WHERE EXISTS (
   SELECT 1 FROM budget_sub_items si
    WHERE si.tenant_id = lt.tenant_id
      AND si.line_template_id = lt.id
 );
