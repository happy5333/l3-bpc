import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

export async function findByUserIds(tenantId, userIds, connection) {
  if (userIds.length === 0) return [];

  const placeholders = userIds.map(() => '?').join(', ');
  const [rows] = await executor(connection).execute(
    `SELECT ur.user_id, r.id, r.code, r.name, r.base_scope
       FROM user_roles ur
       JOIN roles r ON r.tenant_id = ur.tenant_id AND r.id = ur.role_id
      WHERE ur.tenant_id = ? AND ur.user_id IN (${placeholders})
      ORDER BY r.is_built_in DESC, r.id ASC`,
    [tenantId, ...userIds],
  );

  return rows.map((row) => ({
    userId: row.user_id,
    id: row.id,
    code: row.code,
    name: row.name,
    baseScope: row.base_scope,
  }));
}

export async function findRoleIdsByUserId(tenantId, userId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT role_id FROM user_roles WHERE tenant_id = ? AND user_id = ? ORDER BY role_id',
    [tenantId, userId],
  );

  return rows.map((row) => row.role_id);
}

export async function countByRoleId(tenantId, roleId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT COUNT(*) AS total FROM user_roles WHERE tenant_id = ? AND role_id = ?',
    [tenantId, roleId],
  );

  return Number(rows[0].total);
}

export async function replaceForUser(connection, tenantId, userId, roleIds) {
  await connection.execute('DELETE FROM user_roles WHERE tenant_id = ? AND user_id = ?', [
    tenantId,
    userId,
  ]);

  if (roleIds.length === 0) return;

  const values = roleIds.map(() => '(?, ?, ?)').join(', ');
  const params = roleIds.flatMap((roleId) => [tenantId, userId, roleId]);
  await connection.execute(
    `INSERT INTO user_roles (tenant_id, user_id, role_id) VALUES ${values}`,
    params,
  );
}
