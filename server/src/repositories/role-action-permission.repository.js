import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

export async function listActionIdsByRole(tenantId, roleId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT action_id FROM role_action_permissions WHERE tenant_id = ? AND role_id = ?',
    [tenantId, roleId],
  );

  return rows.map((row) => row.action_id);
}

export async function replaceAll(connection, tenantId, roleId, actionIds) {
  await connection.execute(
    'DELETE FROM role_action_permissions WHERE tenant_id = ? AND role_id = ?',
    [tenantId, roleId],
  );

  if (actionIds.length === 0) return;

  const values = actionIds.map(() => '(?, ?, ?)').join(', ');
  const params = actionIds.flatMap((actionId) => [tenantId, roleId, actionId]);
  await connection.execute(
    `INSERT INTO role_action_permissions (tenant_id, role_id, action_id) VALUES ${values}`,
    params,
  );
}
