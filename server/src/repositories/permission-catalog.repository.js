import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

export async function listModules(tenantId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, code, name_key, sort_order, is_enabled FROM permission_modules WHERE tenant_id = ? ORDER BY sort_order, id',
    [tenantId],
  );

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    nameKey: row.name_key,
    sortOrder: row.sort_order,
    isEnabled: Boolean(row.is_enabled),
  }));
}

export async function listMenus(tenantId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, module_id, code, name_key, sort_order, is_enabled FROM permission_menus WHERE tenant_id = ? ORDER BY sort_order, id',
    [tenantId],
  );

  return rows.map((row) => ({
    id: row.id,
    moduleId: row.module_id,
    code: row.code,
    nameKey: row.name_key,
    sortOrder: row.sort_order,
    isEnabled: Boolean(row.is_enabled),
  }));
}

export async function listActions(tenantId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, menu_id, code, name_key, sort_order, is_enabled FROM permission_actions WHERE tenant_id = ? ORDER BY sort_order, id',
    [tenantId],
  );

  return rows.map((row) => ({
    id: row.id,
    menuId: row.menu_id,
    code: row.code,
    nameKey: row.name_key,
    sortOrder: row.sort_order,
    isEnabled: Boolean(row.is_enabled),
  }));
}

export async function listFields(tenantId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, menu_id, code, name_key, sort_order, is_enabled FROM permission_fields WHERE tenant_id = ? ORDER BY sort_order, id',
    [tenantId],
  );

  return rows.map((row) => ({
    id: row.id,
    menuId: row.menu_id,
    code: row.code,
    nameKey: row.name_key,
    sortOrder: row.sort_order,
    isEnabled: Boolean(row.is_enabled),
  }));
}

/** 该菜单下是否 seed 了字段目录。>0 表示该菜单启用字段权限模型。 */
export async function countFieldsByMenuCode(tenantId, menuCode, connection) {
  const [rows] = await executor(connection).execute(
    `SELECT COUNT(pf.id) AS cnt
       FROM permission_fields pf
       JOIN permission_menus pm ON pm.tenant_id = pf.tenant_id AND pm.id = pf.menu_id
      WHERE pf.tenant_id = ? AND pm.code = ? AND pf.is_enabled = 1`,
    [tenantId, menuCode],
  );
  return Number(rows[0]?.cnt ?? 0);
}

export async function findActionCodesByRoleId(tenantId, roleId, connection) {
  const [rows] = await executor(connection).execute(
    `SELECT pa.code
       FROM role_action_permissions rap
       JOIN permission_actions pa ON pa.tenant_id = rap.tenant_id AND pa.id = rap.action_id
      WHERE rap.tenant_id = ? AND rap.role_id = ?`,
    [tenantId, roleId],
  );

  return rows.map((row) => row.code);
}

// 权限判定：任一启用角色命中即视为当前用户拥有该操作权限
export async function existsActionCodeForUser(tenantId, userId, code, connection) {
  const [rows] = await executor(connection).execute(
    `SELECT 1
       FROM user_roles ur
       JOIN roles r ON r.tenant_id = ur.tenant_id AND r.id = ur.role_id AND r.status = 'enabled'
       JOIN role_action_permissions rap ON rap.tenant_id = r.tenant_id AND rap.role_id = r.id
       JOIN permission_actions pa ON pa.tenant_id = rap.tenant_id AND pa.id = rap.action_id
      WHERE ur.tenant_id = ? AND ur.user_id = ? AND pa.code = ? AND pa.is_enabled = 1
      LIMIT 1`,
    [tenantId, userId, code],
  );

  return rows.length > 0;
}

export async function findActionIdsByCodes(tenantId, codes, connection) {
  if (codes.length === 0) return [];

  const placeholders = codes.map(() => '?').join(', ');
  const [rows] = await executor(connection).execute(
    `SELECT id, code, is_enabled FROM permission_actions WHERE tenant_id = ? AND code IN (${placeholders})`,
    [tenantId, ...codes],
  );

  return rows.map((row) => ({ id: row.id, code: row.code, isEnabled: Boolean(row.is_enabled) }));
}

export async function findFieldIdsByRefs(tenantId, refs, connection) {
  if (refs.length === 0) return [];

  const placeholders = refs.map(() => '(?, ?)').join(', ');
  const params = refs.flatMap((ref) => [ref.menuCode, ref.fieldCode]);
  const [rows] = await executor(connection).execute(
    `SELECT pf.id, pf.code, pf.is_enabled, pm.code AS menu_code, pm.is_enabled AS menu_is_enabled
       FROM permission_fields pf
       JOIN permission_menus pm ON pm.tenant_id = pf.tenant_id AND pm.id = pf.menu_id
      WHERE pf.tenant_id = ? AND (pm.code, pf.code) IN (${placeholders})`,
    [tenantId, ...params],
  );

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    menuCode: row.menu_code,
    isEnabled: Boolean(row.is_enabled) && Boolean(row.menu_is_enabled),
  }));
}
