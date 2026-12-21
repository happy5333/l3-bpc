import { Router } from 'express';
import { authenticate, requirePermission, tenantContext } from '../container.js';
import { validateRequest } from '../middlewares/validate-request.js';
import * as userController from '../controllers/system/user.controller.js';
import * as roleController from '../controllers/system/role.controller.js';
import * as organizationController from '../controllers/system/organization.controller.js';
import * as budgetCycleController from '../controllers/system/budget-cycle.controller.js';
import * as permissionCatalogController from '../controllers/system/permission-catalog.controller.js';
import * as rolePermissionController from '../controllers/system/role-permission.controller.js';
import {
  assignRolesSchema,
  createUserSchema,
  listUsersQuerySchema,
  resetPasswordSchema,
  updateUserSchema,
  userIdParamSchema,
} from '../schemas/system/user.schema.js';
import {
  createRoleSchema,
  listRolesQuerySchema,
  updateRoleSchema,
} from '../schemas/system/role.schema.js';
import {
  createOrganizationSchema,
  listOrganizationsQuerySchema,
  moveOrganizationSchema,
  updateOrganizationSchema,
  updateOrganizationStatusSchema,
} from '../schemas/system/organization.schema.js';
import {
  createCycleSchema,
  listCyclesQuerySchema,
  setCurrentCycleSchema,
  updateCycleSchema,
  updateCycleStatusSchema,
} from '../schemas/system/budget-cycle.schema.js';
import {
  dimensionCodeParamSchema,
  listDimensionValuesQuerySchema,
  listDimensionsQuerySchema,
  saveRolePermissionConfigSchema,
} from '../schemas/system/permission.schema.js';
import { idParamSchema, roleIdParamSchema } from '../schemas/system/common.schema.js';

const router = Router();

router.use(authenticate, tenantContext);

const can = requirePermission;

/* 用户管理（L3-BPC-SPEC-004 §6.2） */
router.get(
  '/users',
  can('user:read'),
  validateRequest({ query: listUsersQuerySchema }),
  userController.list,
);
router.get(
  '/users/:id',
  can('user:read'),
  validateRequest({ params: userIdParamSchema }),
  userController.detail,
);
router.post(
  '/users',
  can('user:create'),
  validateRequest({ body: createUserSchema }),
  userController.create,
);
router.patch(
  '/users/:id',
  can('user:update'),
  validateRequest({ params: userIdParamSchema, body: updateUserSchema }),
  userController.update,
);
router.put(
  '/users/:id/roles',
  can('user:update'),
  validateRequest({ params: userIdParamSchema, body: assignRolesSchema }),
  userController.assignRoles,
);
router.post(
  '/users/:id/password-reset',
  can('user:reset-password'),
  validateRequest({ params: userIdParamSchema, body: resetPasswordSchema }),
  userController.resetPassword,
);

/* 角色管理（L3-BPC-SPEC-004 §6.3） */
router.get(
  '/roles',
  can('role:read'),
  validateRequest({ query: listRolesQuerySchema }),
  roleController.list,
);
router.post(
  '/roles',
  can('role:create'),
  validateRequest({ body: createRoleSchema }),
  roleController.create,
);
router.patch(
  '/roles/:id',
  can('role:update'),
  validateRequest({ params: idParamSchema, body: updateRoleSchema }),
  roleController.update,
);
router.delete(
  '/roles/:id',
  can('role:delete'),
  validateRequest({ params: idParamSchema }),
  roleController.remove,
);

/* 角色权限配置（L3-BPC-SPEC-005 §7.1 / §7.3） */
router.get(
  '/roles/:roleId/permission-config',
  can('role:assign-perm'),
  validateRequest({ params: roleIdParamSchema }),
  rolePermissionController.get,
);
router.put(
  '/roles/:roleId/permission-config',
  can('role:assign-perm'),
  validateRequest({ params: roleIdParamSchema, body: saveRolePermissionConfigSchema }),
  rolePermissionController.save,
);

/* 权限目录与业务维度（L3-BPC-SPEC-005 §7.2 / §7.4 / §7.5） */
router.get('/permission-catalog', can('role:assign-perm'), permissionCatalogController.getCatalog);
router.get(
  '/dimensions',
  can('role:assign-perm'),
  validateRequest({ query: listDimensionsQuerySchema }),
  permissionCatalogController.listDimensions,
);
router.get(
  '/dimensions/:dimensionCode/values',
  can('role:assign-perm'),
  validateRequest({ params: dimensionCodeParamSchema, query: listDimensionValuesQuerySchema }),
  permissionCatalogController.listDimensionValues,
);

/* 组织架构（L3-BPC-SPEC-004 §6.4） */
router.get(
  '/organizations/tree',
  can('org:read'),
  validateRequest({ query: listOrganizationsQuerySchema }),
  organizationController.tree,
);
router.post(
  '/organizations',
  can('org:create'),
  validateRequest({ body: createOrganizationSchema }),
  organizationController.create,
);
router.patch(
  '/organizations/:id',
  can('org:update'),
  validateRequest({ params: idParamSchema, body: updateOrganizationSchema }),
  organizationController.update,
);
router.post(
  '/organizations/:id/move',
  can('org:move'),
  validateRequest({ params: idParamSchema, body: moveOrganizationSchema }),
  organizationController.move,
);
router.post(
  '/organizations/:id/status',
  can('org:status'),
  validateRequest({ params: idParamSchema, body: updateOrganizationStatusSchema }),
  organizationController.updateStatus,
);
router.delete(
  '/organizations/:id',
  can('org:delete'),
  validateRequest({ params: idParamSchema }),
  organizationController.remove,
);

/* 预算周期（L3-BPC-SPEC-004 §6.5） */
router.get(
  '/budget-cycles',
  can('cycle:read'),
  validateRequest({ query: listCyclesQuerySchema }),
  budgetCycleController.list,
);
router.get('/budget-cycles/options', can('cycle:read'), budgetCycleController.options);
router.post(
  '/budget-cycles',
  can('cycle:create'),
  validateRequest({ body: createCycleSchema }),
  budgetCycleController.create,
);
router.patch(
  '/budget-cycles/:id',
  can('cycle:update'),
  validateRequest({ params: idParamSchema, body: updateCycleSchema }),
  budgetCycleController.update,
);
router.post(
  '/budget-cycles/:id/status',
  can('cycle:status'),
  validateRequest({ params: idParamSchema, body: updateCycleStatusSchema }),
  budgetCycleController.updateStatus,
);
router.post(
  '/budget-cycles/:id/current',
  can('cycle:set-current'),
  validateRequest({ params: idParamSchema, body: setCurrentCycleSchema }),
  budgetCycleController.setCurrent,
);
router.delete(
  '/budget-cycles/:id',
  can('cycle:delete'),
  validateRequest({ params: idParamSchema }),
  budgetCycleController.remove,
);

export default router;
