import { DomainError, ERROR_CODES } from '../utils/errors.js';
import { ROLE_CODE } from '../models/role-permission.constants.js';

export function createProfileService({
  userRepository,
  roleRepository,
  permissionCatalogRepository,
  permissionService,
  roleFieldPermissionRepository,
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
        return { ...base, effectivePermissions: [], permissionsDeterminable: false, effectiveFieldPermissions: [] };
      }

      if (roles.some((role) => role.isBuiltIn && role.code === ROLE_CODE.SUPER_ADMIN)) {
        // 超管：返回所有启用字段的全部权限，前端默认全部放开
        const [menus, fields] = await Promise.all([
          permissionCatalogRepository.listMenus(account.tenantId),
          permissionCatalogRepository.listFields(account.tenantId),
        ]);
        const menuById = new Map(menus.map((m) => [m.id, m.code]));
        const effectiveFieldPermissions = fields
          .filter((f) => f.isEnabled && menuById.has(f.menuId))
          .map((f) => ({
            menuCode: menuById.get(f.menuId),
            fieldCode: f.code,
            canView: true,
            canMask: false,
            canEdit: true,
            canExport: true,
          }));

        return {
          ...base,
          effectivePermissions: await permissionService.listAllActionCodes(account.tenantId),
          permissionsDeterminable: true,
          effectiveFieldPermissions,
        };
      }

      if (roles.length > 1) {
        return { ...base, effectivePermissions: null, permissionsDeterminable: false, effectiveFieldPermissions: [] };
      }

      const codes = await permissionCatalogRepository.findActionCodesByRoleId(
        account.tenantId,
        roles[0].id,
      );
      const fieldGrants = await roleFieldPermissionRepository.listByRole(account.tenantId, roles[0].id);

      return {
        ...base,
        effectivePermissions: [...new Set(codes)].sort(),
        permissionsDeterminable: true,
        effectiveFieldPermissions: fieldGrants
          .filter((g) => g.isEnabled)
          .map((g) => ({
            menuCode: g.menuCode,
            fieldCode: g.fieldCode,
            canView: g.canView,
            canMask: g.canMask,
            canEdit: g.canEdit,
            canExport: g.canExport,
          })),
      };
    },
  };
}
