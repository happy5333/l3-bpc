import * as userRepository from './repositories/user.repository.js';
import * as refreshTokenRepository from './repositories/refresh-token.repository.js';
import * as roleRepository from './repositories/role.repository.js';
import * as userRoleRepository from './repositories/user-role.repository.js';
import * as organizationRepository from './repositories/organization.repository.js';
import * as budgetCycleRepository from './repositories/budget-cycle.repository.js';
import * as auditRepository from './repositories/audit.repository.js';
import * as permissionCatalogRepository from './repositories/permission-catalog.repository.js';
import * as roleActionPermissionRepository from './repositories/role-action-permission.repository.js';
import * as roleFieldPermissionRepository from './repositories/role-field-permission.repository.js';
import * as dimensionRepository from './repositories/business-dimension.repository.js';
import * as roleDimensionRuleRepository from './repositories/role-dimension-rule.repository.js';
import * as systemParamRepository from './repositories/system-param.repository.js';
import * as tenantRepository from './repositories/tenant.repository.js';
import * as passwordResetTokenRepository from './repositories/password-reset-token.repository.js';
import * as budgetLineTemplateRepository from './repositories/budget-line-template.repository.js';
import * as budgetSubItemRepository from './repositories/budget-sub-item.repository.js';
import * as budgetDimensionRepository from './repositories/budget-dimension.repository.js';
import { withTransaction } from './db/pool.js';
import { hashPassword, verifyPassword } from './utils/password.js';
import {
  createTokenSigner,
  generateRefreshToken,
  hashRefreshToken,
  generatePasswordResetToken,
  hashPasswordResetToken,
} from './utils/token.js';
import { logger } from './utils/logger.js';
import { env } from './config/env.js';
import { createMailer } from './clients/mailer/index.js';
import { createAuthService } from './services/auth.service.js';
import { createAuditService } from './services/audit.service.js';
import { createConfigService } from './services/config.service.js';
import { createEntitlementService } from './services/entitlement.service.js';
import { createLifecycleEventService } from './services/lifecycle-event.service.js';
import { createPermissionService } from './services/permission.service.js';
import { createFieldPermissionService } from './services/field-permission.service.js';
import { createProfileService } from './services/profile.service.js';
import { createPasswordResetService } from './services/password-reset.service.js';
import { createSystemUserService } from './services/system/user.service.js';
import { createSystemRoleService } from './services/system/role.service.js';
import { createSystemOrganizationService } from './services/system/organization.service.js';
import { createBudgetCycleService } from './services/system/budget-cycle.service.js';
import { createBudgetLineTemplateService } from './services/system/budget-line-template.service.js';
import { createBudgetSubItemService } from './services/system/budget-sub-item.service.js';
import { createBudgetDimensionService } from './services/system/budget-dimension.service.js';
import { createPermissionCatalogService } from './services/system/permission-catalog.service.js';
import { createBusinessDimensionService } from './services/system/business-dimension.service.js';
import { createRolePermissionConfigService } from './services/system/role-permission-config.service.js';
import { createAuthenticate } from './middlewares/authenticate.js';
import { createTenantContext } from './middlewares/tenant-context.js';
import { createRequirePermission } from './middlewares/require-permission.js';
import { createRequireFieldEdit } from './middlewares/require-field-edit.js';

const signAccessToken = createTokenSigner({
  secret: env.JWT_SECRET,
  expiresIn: env.JWT_EXPIRES_IN,
});

export const auditService = createAuditService({ auditRepository });
export const configService = createConfigService({ systemParamRepository, logger });
export const entitlementService = createEntitlementService();
export const lifecycleEventService = createLifecycleEventService({ logger });

export const authService = createAuthService({
  userRepository,
  refreshTokenRepository,
  withTransaction,
  hashPassword,
  verifyPassword,
  signAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  expiresIn: env.JWT_EXPIRES_IN,
  refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
  auditService,
});

const mailer = createMailer({
  provider: env.MAIL_PROVIDER,
  from: env.MAIL_FROM,
  mockDir: env.MAIL_MOCK_DIR,
  smtp: {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    password: env.SMTP_PASSWORD,
  },
});

export const passwordResetService = createPasswordResetService({
  userRepository,
  refreshTokenRepository,
  passwordResetTokenRepository,
  withTransaction,
  hashPassword,
  generatePasswordResetToken,
  hashPasswordResetToken,
  mailer,
  auditService,
  logger,
  frontendBaseUrl: env.FRONTEND_BASE_URL,
  tokenTtlMinutes: env.PASSWORD_RESET_TOKEN_TTL_MINUTES,
});

export const permissionService = createPermissionService({
  roleRepository,
  permissionCatalogRepository,
});

export const fieldPermissionService = createFieldPermissionService({
  roleRepository,
  roleFieldPermissionRepository,
  permissionCatalogRepository,
});

export const profileService = createProfileService({
  userRepository,
  roleRepository,
  permissionCatalogRepository,
  permissionService,
  roleFieldPermissionRepository,
});

export const systemUserService = createSystemUserService({
  userRepository,
  userRoleRepository,
  roleRepository,
  organizationRepository,
  refreshTokenRepository,
  withTransaction,
  hashPassword,
  verifyPassword,
  auditService,
  lifecycleEventService,
});

export const systemRoleService = createSystemRoleService({
  roleRepository,
  userRoleRepository,
  roleActionPermissionRepository,
  roleFieldPermissionRepository,
  roleDimensionRuleRepository,
  withTransaction,
  auditService,
  lifecycleEventService,
});

export const systemOrganizationService = createSystemOrganizationService({
  organizationRepository,
  userRepository,
  tenantRepository,
  withTransaction,
  auditService,
});

export const budgetCycleService = createBudgetCycleService({
  budgetCycleRepository,
  tenantRepository,
  withTransaction,
  auditService,
});

export const budgetLineTemplateService = createBudgetLineTemplateService({
  budgetLineTemplateRepository,
  budgetSubItemRepository,
  tenantRepository,
  withTransaction,
  auditService,
  fieldPermissionService,
});

export const budgetSubItemService = createBudgetSubItemService({
  budgetSubItemRepository,
  budgetLineTemplateRepository,
  tenantRepository,
  withTransaction,
  auditService,
  fieldPermissionService,
});

export const budgetDimensionService = createBudgetDimensionService({
  budgetDimensionRepository,
  tenantRepository,
  withTransaction,
  auditService,
  fieldPermissionService,
});

export const permissionCatalogService = createPermissionCatalogService({ permissionCatalogRepository });

export const businessDimensionService = createBusinessDimensionService({ dimensionRepository });

export const rolePermissionConfigService = createRolePermissionConfigService({
  roleRepository,
  permissionCatalogRepository,
  roleActionPermissionRepository,
  roleFieldPermissionRepository,
  dimensionRepository,
  roleDimensionRuleRepository,
  tenantRepository,
  withTransaction,
  auditService,
});

export const authenticate = createAuthenticate({
  secret: env.JWT_SECRET,
  loadAuthState: userRepository.findAuthStateById,
});
export const tenantContext = createTenantContext({ userRepository });
export const requirePermission = createRequirePermission({ permissionService });
export const requireFieldEdit = createRequireFieldEdit({ fieldPermissionService });

export const repositories = {
  userRepository,
  refreshTokenRepository,
  roleRepository,
  userRoleRepository,
  organizationRepository,
  budgetCycleRepository,
  auditRepository,
  permissionCatalogRepository,
  roleActionPermissionRepository,
  roleFieldPermissionRepository,
  dimensionRepository,
  roleDimensionRuleRepository,
  systemParamRepository,
  tenantRepository,
  passwordResetTokenRepository,
  budgetLineTemplateRepository,
  budgetSubItemRepository,
  budgetDimensionRepository,
};
