import { ROLE_CODE } from '../models/role-permission.constants.js';
import { maskValue, toSnakeCase } from '../utils/field-mask.js';

/**
 * 字段级权限计算。涵盖「编辑 / 查看 / 脱敏」三个维度；导出权限由各自导出接口另行控制。
 */
export function createFieldPermissionService({
  roleRepository,
  roleFieldPermissionRepository,
  permissionCatalogRepository,
}) {
  /** 菜单是否 seed 了字段目录。>0 表示启用字段权限模型。 */
  async function isFieldModelEnabled(tenantId, menuCode) {
    const cnt = await permissionCatalogRepository.countFieldsByMenuCode(tenantId, menuCode);
    return cnt > 0;
  }

  async function isSuperAdmin(tenantId, userId) {
    const roles = await roleRepository.findEnabledRolesByUserId(tenantId, userId);
    return roles.some((r) => r.isBuiltIn && r.code === ROLE_CODE.SUPER_ADMIN);
  }

  /**
   * 编辑维度：返回当前用户在某菜单下的可编辑字段集合。
   *   - null：未启用字段模型或超管，调用方放行。
   *   - Set<string>：snake_case 白名单。
   */
  async function getEditableFields(tenantId, userId, menuCode) {
    if (!(await isFieldModelEnabled(tenantId, menuCode))) return null;

    const roles = await roleRepository.findEnabledRolesByUserId(tenantId, userId);
    if (roles.length === 0) return new Set();

    if (roles.some((r) => r.isBuiltIn && r.code === ROLE_CODE.SUPER_ADMIN)) {
      const fields = await permissionCatalogRepository.listFields(tenantId);
      const menus = await permissionCatalogRepository.listMenus(tenantId);
      const menu = menus.find((m) => m.code === menuCode);
      if (!menu) return new Set();
      return new Set(
        fields.filter((f) => f.menuId === menu.id && f.isEnabled).map((f) => f.code),
      );
    }

    if (roles.length === 1) {
      const grants = await roleFieldPermissionRepository.listByRole(tenantId, roles[0].id);
      const menuGrants = grants.filter((g) => g.menuCode === menuCode && g.isEnabled);
      return new Set(menuGrants.filter((g) => g.canEdit).map((g) => g.fieldCode));
    }

    return new Set();
  }

  /**
   * 查看/脱敏维度：对列表/详情返回的行按字段权限过滤。
   *   - canView=false：删除该字段（前端拿不到值）
   *   - canMask=true：值脱敏
   *   - 其他：原样返回
   *
   * 输入输出对象字段均为 camelCase，与 permission_fields.code(snake_case) 自动互转。
   * 系统字段（id/tenantId/createdAt/updatedAt/createdBy/updatedBy）始终保留，不参与脱敏。
   */
  const SYSTEM_FIELDS = new Set([
    'id',
    'tenantId', 'tenant_id',
    'createdAt', 'created_at',
    'updatedAt', 'updated_at',
    'createdBy', 'created_by',
    'updatedBy', 'updated_by',
  ]);

  async function applyToItems(tenantId, userId, menuCode, items) {
    if (!Array.isArray(items) || items.length === 0) return items;
    if (!(await isFieldModelEnabled(tenantId, menuCode))) return items;
    if (await isSuperAdmin(tenantId, userId)) return items;

    const roles = await roleRepository.findEnabledRolesByUserId(tenantId, userId);

    // 查询该菜单所有 seed 字段（含未配置字段，未配置视为 canView=false）
    const allFields = await permissionCatalogRepository.listFields(tenantId);
    const menus = await permissionCatalogRepository.listMenus(tenantId);
    const menu = menus.find((m) => m.code === menuCode);
    if (!menu) return items;
    const menuFieldCodes = allFields
      .filter((f) => f.menuId === menu.id && f.isEnabled)
      .map((f) => f.code);

    // 角色字段授权映射（单角色才生效）
    const grantMap = new Map();
    if (roles.length === 1) {
      const grants = await roleFieldPermissionRepository.listByRole(tenantId, roles[0].id);
      for (const g of grants) {
        if (g.menuCode === menuCode && g.isEnabled) {
          grantMap.set(g.fieldCode, g);
        }
      }
    }

    return items.map((item) => {
      const next = { ...item };
      for (const key of Object.keys(next)) {
        if (SYSTEM_FIELDS.has(key)) continue;
        const snake = toSnakeCase(key);
        if (!menuFieldCodes.includes(snake)) continue; // 未 seed 的字段不参与过滤

        const grant = grantMap.get(snake);
        const canView = Boolean(grant?.canView);
        const canMask = Boolean(grant?.canMask);

        if (!canView) {
          delete next[key];
        } else if (canMask) {
          next[key] = maskValue(next[key]);
        }
      }
      return next;
    });
  }

  return { getEditableFields, applyToItems };
}
