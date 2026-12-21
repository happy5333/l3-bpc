import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

export async function listByRole(tenantId, roleId, connection) {
  const [rows] = await executor(connection).execute(
    `SELECT pf.id, pf.code, pf.is_enabled, pm.code AS menu_code, pm.is_enabled AS menu_is_enabled,
            rfp.can_view, rfp.can_mask, rfp.can_edit, rfp.can_export
       FROM role_field_permissions rfp
       JOIN permission_fields pf ON pf.tenant_id = rfp.tenant_id AND pf.id = rfp.field_id
       JOIN permission_menus pm ON pm.tenant_id = pf.tenant_id AND pm.id = pf.menu_id
      WHERE rfp.tenant_id = ? AND rfp.role_id = ?
      ORDER BY pm.sort_order, pf.sort_order`,
    [tenantId, roleId],
  );

  return rows.map((row) => ({
    fieldId: row.id,
    fieldCode: row.code,
    menuCode: row.menu_code,
    canView: Boolean(row.can_view),
    canMask: Boolean(row.can_mask),
    canEdit: Boolean(row.can_edit),
    canExport: Boolean(row.can_export),
    isEnabled: Boolean(row.is_enabled) && Boolean(row.menu_is_enabled),
  }));
}

export async function replaceAll(connection, tenantId, roleId, grants) {
  await connection.execute(
    'DELETE FROM role_field_permissions WHERE tenant_id = ? AND role_id = ?',
    [tenantId, roleId],
  );

  if (grants.length === 0) return;

  const values = grants.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ');
  const params = grants.flatMap((grant) => [
    tenantId,
    roleId,
    grant.fieldId,
    grant.canView ? 1 : 0,
    grant.canMask ? 1 : 0,
    grant.canEdit ? 1 : 0,
    grant.canExport ? 1 : 0,
  ]);

  await connection.execute(
    `INSERT INTO role_field_permissions (tenant_id, role_id, field_id, can_view, can_mask, can_edit, can_export) VALUES ${values}`,
    params,
  );
}
