-- L3-BPC-SPEC-004 系统管理：审计日志（只追加）

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  `tenant_id` BIGINT UNSIGNED NOT NULL COMMENT '所属租户ID',
  `actor_user_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '操作人ID，未知账号登录失败时为空',
  `actor_email_snapshot` VARCHAR(191) NOT NULL DEFAULT '' COMMENT '操作人邮箱快照',
  `module` VARCHAR(64) NOT NULL COMMENT '模块：auth.login/system.user/system.role/system.org/system.cycle/system.param',
  `action` VARCHAR(64) NOT NULL COMMENT '动作编码，如 role.permission.update',
  `target_type` VARCHAR(64) NOT NULL COMMENT '对象类型',
  `target_id` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '对象ID（字符串化）',
  `result` VARCHAR(16) NOT NULL COMMENT '结果：success/failure',
  `before_json` JSON NULL COMMENT '变更前快照',
  `after_json` JSON NULL COMMENT '变更后快照',
  `diff_json` JSON NULL COMMENT '差异快照',
  `ip` VARCHAR(45) NOT NULL DEFAULT '' COMMENT '来源IP',
  `user_agent` VARCHAR(255) NOT NULL DEFAULT '' COMMENT 'User-Agent',
  `trace_id` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '请求追踪ID',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_audit_logs_tenant_created` (`tenant_id`, `created_at`),
  KEY `idx_audit_logs_tenant_module_action` (`tenant_id`, `module`, `action`),
  KEY `idx_audit_logs_tenant_actor` (`tenant_id`, `actor_user_id`),
  CONSTRAINT `chk_audit_logs_result` CHECK (`result` IN ('success', 'failure')),
  CONSTRAINT `fk_audit_logs_tenant_id` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_general_ci COMMENT = '审计日志表';
