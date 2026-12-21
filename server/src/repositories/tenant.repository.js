import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

// 租户行是租户级串行化互斥点：周期判重、组织移动、全局锁顺序的起点
export async function lockTenant(connection, tenantId) {
  const [rows] = await executor(connection).execute(
    'SELECT id FROM tenants WHERE id = ? FOR UPDATE',
    [tenantId],
  );

  return rows[0] ? { id: rows[0].id } : null;
}
