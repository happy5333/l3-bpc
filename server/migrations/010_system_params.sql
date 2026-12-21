-- L3-BPC-SPEC-004 系统管理：系统参数（P1 建表，本期只读消费）

CREATE TABLE IF NOT EXISTS `system_params` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `scope` VARCHAR(16) NOT NULL COMMENT '作用域：platform/tenant',
  `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '租户ID，platform 级为0',
  `param_group` VARCHAR(32) NOT NULL COMMENT '参数分组：basic/finance/notify/security/integration',
  `param_key` VARCHAR(100) NOT NULL COMMENT '参数键',
  `value_type` VARCHAR(16) NOT NULL COMMENT '值类型：string/number/boolean/json',
  `value` TEXT NOT NULL COMMENT '参数值',
  `is_builtin` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否内置只读参数',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '排序值',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_system_params_scope_tenant_key` (`scope`, `tenant_id`, `param_key`),
  CONSTRAINT `chk_system_params_scope` CHECK (`scope` IN ('platform', 'tenant')),
  CONSTRAINT `chk_system_params_value_type` CHECK (`value_type` IN ('string', 'number', 'boolean', 'json'))
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '系统参数表';
