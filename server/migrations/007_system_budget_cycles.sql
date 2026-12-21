-- L3-BPC-SPEC-004 系统管理：预算周期（生成列 + 唯一索引保证唯一当前周期）

CREATE TABLE IF NOT EXISTS `budget_cycles` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '周期主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `code` VARCHAR(50) NOT NULL COMMENT '周期编码，租户内唯一，非草稿不可改',
  `name` VARCHAR(100) NOT NULL COMMENT '周期名称',
  `start_date` DATE NOT NULL COMMENT '开始日期',
  `end_date` DATE NOT NULL COMMENT '结束日期',
  `status` VARCHAR(16) NOT NULL DEFAULT 'draft' COMMENT '状态：draft/open/locked/closed',
  `is_current` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否当前周期',
  `current_flag` TINYINT UNSIGNED GENERATED ALWAYS AS (IF(`is_current` = 1, 1, NULL)) STORED COMMENT '唯一当前周期守卫列',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_budget_cycles_tenant_code` (`tenant_id`, `code`),
  UNIQUE KEY `uk_budget_cycles_tenant_current` (`tenant_id`, `current_flag`),
  UNIQUE KEY `uk_budget_cycles_tenant_id` (`tenant_id`, `id`),
  KEY `idx_budget_cycles_tenant_status` (`tenant_id`, `status`),
  CONSTRAINT `chk_budget_cycles_period` CHECK (`start_date` < `end_date`),
  CONSTRAINT `chk_budget_cycles_status` CHECK (`status` IN ('draft', 'open', 'locked', 'closed')),
  CONSTRAINT `fk_budget_cycles_tenant_id` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '预算周期表';
