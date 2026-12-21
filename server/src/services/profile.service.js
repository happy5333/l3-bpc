import { DomainError, ERROR_CODES } from '../utils/errors.js';
import { ROLE_CODE } from '../models/role-permission.constants.js';

export function createProfileService({
  userRepository,
  roleRepository,
  permissionCatalogRepository,
  permissionService,
}) {
  return {
    // L3-BPC-SPEC-004 §6.6：JWT 不携带权限，/me 实时读库，供前端控制菜单与按钮
    async getProfile(userId) {
      const account = await userRepository.findAccountById(userId);

      if (!account) {
        throw new DomainError('用户不存在', ERROR_CODES.NOT_FOUND);
      }

      if (account.status !== 'enabled') {
        throw new DomainError('账号已禁用，请联系管理员', ERROR_CODES.ACCOUNT_DISABLED);
      }

      const roles = await roleRepository.findEnabledRolesByUserId(account.tenantId, userId);
      const base = {
        id: account.id,
        email: account.email,
        displayName: account.displayName,
        tenantId: account.tenantId,
        organizationId: account.organizationId,
        status: account.status,
        lastLoginAt: account.lastLoginAt,
        createdAt: account.createdAt,
        roles: roles.map((role) => ({
          id: role.id,
          code: role.code,
          name: role.name,
          isBuiltIn: role.isBuiltIn,
          baseScope: role.baseScope,
        })),
      };

      // 第一阶段权限判定：无角色即无权限；多角色且无超管时不可确定
      if (roles.length === 0) {
        return { ...base, effectivePermissions: [], permissionsDeterminable: false };
      }

      if (roles.some((role) => role.isBuiltIn && role.code === ROLE_CODE.SUPER_ADMIN)) {
        return { ...base, effectivePermissions: await permissionService.listAllActionCodes(account.tenantId), permissionsDeterminable: true };
      }

      if (roles.length > 1) {
        return { ...base, effectivePermissions: null, permissionsDeterminable: false };
      }

      const codes = await permissionCatalogRepository.findActionCodesByRoleId(
        account.tenantId,
        roles[0].id,
      );

      return {
        ...base,
        effectivePermissions: [...new Set(codes)].sort(),
        permissionsDeterminable: true,
      };
    },
  };
}
