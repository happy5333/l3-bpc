import { ROLE_CODE } from '../models/role-permission.constants.js';

export function createPermissionService({ roleRepository, permissionCatalogRepository }) {
  async function loadEffectivePermissions(tenantId, userId) {
    const roles = await roleRepository.findEnabledRolesByUserId(tenantId, userId);

    // 第一阶段规则：启用角色集合为空直接拒绝
    if (roles.length === 0) {
      return { roles, codes: new Set() };
    }

    // 含内置超管直接放行全部启用操作
    if (roles.some((role) => role.isBuiltIn && role.code === ROLE_CODE.SUPER_ADMIN)) {
      const actions = await permissionCatalogRepository.listActions(tenantId);
      return {
        roles,
        codes: new Set(actions.filter((action) => action.isEnabled).map((action) => action.code)),
      };
    }

    // 恰好一个角色：按该角色的操作授权判定
    if (roles.length === 1) {
      const codes = await permissionCatalogRepository.findActionCodesByRoleId(tenantId, roles[0].id);
      return { roles, codes: new Set(codes) };
    }

    // 多角色且无超管：一律拒绝，不做并集/交集/优先级计算
    return { roles, codes: new Set() };
  }

  return {
    loadEffectivePermissions,

    async listAllActionCodes(tenantId) {
      const actions = await permissionCatalogRepository.listActions(tenantId);
      return actions
        .filter((action) => action.isEnabled)
        .map((action) => action.code)
        .sort();
    },

    async hasPermission(tenantId, userId, code) {
      const { codes } = await loadEffectivePermissions(tenantId, userId);
      return codes.has(code);
    },
  };
}
