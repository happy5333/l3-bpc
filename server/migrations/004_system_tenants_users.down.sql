ALTER TABLE `users`
  DROP FOREIGN KEY `fk_users_tenant_id`,
  DROP CHECK `chk_users_status`,
  DROP INDEX `idx_users_tenant_org`,
  DROP INDEX `idx_users_tenant_status`,
  DROP INDEX `uk_users_tenant_id_id`,
  DROP COLUMN `external_subject`,
  DROP COLUMN `auth_provider`,
  DROP COLUMN `last_login_at`,
  DROP COLUMN `status`,
  DROP COLUMN `organization_id`,
  DROP COLUMN `display_name`,
  DROP COLUMN `tenant_id`;

DROP TABLE IF EXISTS `tenants`;
