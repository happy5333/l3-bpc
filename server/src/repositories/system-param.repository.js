import { pool } from '../db/pool.js';

export async function findByKey(scope, tenantId, key) {
  const [rows] = await pool.execute(
    'SELECT param_key, value_type, value FROM system_params WHERE scope = ? AND tenant_id = ? AND param_key = ? LIMIT 1',
    [scope, tenantId, key],
  );

  return rows[0] ?? null;
}

export async function listByScope(scope, tenantId) {
  const [rows] = await pool.execute(
    'SELECT param_key, param_group, value_type, value, is_builtin FROM system_params WHERE scope = ? AND tenant_id = ? ORDER BY param_group, sort_order, id',
    [scope, tenantId],
  );

  return rows;
}
