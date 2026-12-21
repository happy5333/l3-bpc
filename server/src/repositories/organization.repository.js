import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

const ORG_SELECT = `SELECT o.id, o.parent_id, o.code, o.name, o.type, o.leader_user_id, o.sort_order,
         o.level, o.path, o.status, u.display_name AS leader_name, u.status AS leader_status,
         (SELECT COUNT(*) FROM users m WHERE m.tenant_id = o.tenant_id AND m.organization_id = o.id) AS member_count
    FROM organizations o
    LEFT JOIN users u ON u.tenant_id = o.tenant_id AND u.id = o.leader_user_id`;

function mapOrg(row) {
  return {
    id: row.id,
    parentId: row.parent_id,
    code: row.code,
    name: row.name,
    type: row.type,
    leaderUserId: row.leader_user_id,
    leaderName: row.leader_name ?? null,
    leaderStatus: row.leader_status ?? null,
    sortOrder: row.sort_order,
    level: row.level,
    path: row.path,
    status: row.status,
    memberCount: Number(row.member_count ?? 0),
  };
}

export async function listAll(tenantId, connection) {
  const [rows] = await executor(connection).execute(
    `${ORG_SELECT} WHERE o.tenant_id = ? ORDER BY o.path, o.sort_order, o.id`,
    [tenantId],
  );

  return rows.map(mapOrg);
}

export async function findById(tenantId, organizationId, connection) {
  const [rows] = await executor(connection).execute(
    `${ORG_SELECT} WHERE o.tenant_id = ? AND o.id = ? LIMIT 1`,
    [tenantId, organizationId],
  );

  return rows[0] ? mapOrg(rows[0]) : null;
}

export async function findForUpdate(tenantId, organizationId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, parent_id, code, name, type, leader_user_id, sort_order, level, path, status FROM organizations WHERE tenant_id = ? AND id = ? LIMIT 1 FOR UPDATE',
    [tenantId, organizationId],
  );
  const row = rows[0];

  if (!row) return null;

  return {
    id: row.id,
    parentId: row.parent_id,
    code: row.code,
    name: row.name,
    type: row.type,
    leaderUserId: row.leader_user_id,
    sortOrder: row.sort_order,
    level: row.level,
    path: row.path,
    status: row.status,
  };
}

export async function findByCode(tenantId, code, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id FROM organizations WHERE tenant_id = ? AND code = ? LIMIT 1',
    [tenantId, code],
  );

  return rows[0] ? { id: rows[0].id } : null;
}

export async function countChildren(tenantId, organizationId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT COUNT(*) AS total FROM organizations WHERE tenant_id = ? AND parent_id = ?',
    [tenantId, organizationId],
  );

  return Number(rows[0].total);
}

export async function countMembers(tenantId, organizationId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT COUNT(*) AS total FROM users WHERE tenant_id = ? AND organization_id = ?',
    [tenantId, organizationId],
  );

  return Number(rows[0].total);
}

export async function listSubtreeIds(tenantId, prefix, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id FROM organizations WHERE tenant_id = ? AND path LIKE ?',
    [tenantId, `${prefix}%`],
  );

  return rows.map((row) => row.id);
}

// path 含自身自增 ID，先插入占位再回写，全程在同一事务内完成
export async function create({ tenantId, parentId, code, name, type, leaderUserId, sortOrder, level, path }, connection) {
  const [result] = await executor(connection).execute(
    `INSERT INTO organizations (tenant_id, parent_id, code, name, type, leader_user_id, sort_order, level, path)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [tenantId, parentId ?? null, code, name, type, leaderUserId ?? null, sortOrder, level, path],
  );

  return result.insertId;
}

export async function setPath(connection, tenantId, organizationId, path) {
  await connection.execute('UPDATE organizations SET path = ? WHERE tenant_id = ? AND id = ?', [
    path,
    tenantId,
    organizationId,
  ]);
}

export async function updateInfo({ tenantId, organizationId, name, type, leaderUserId, sortOrder }, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE organizations SET name = ?, type = ?, leader_user_id = ?, sort_order = ? WHERE tenant_id = ? AND id = ?',
    [name, type, leaderUserId ?? null, sortOrder, tenantId, organizationId],
  );

  return result.affectedRows;
}

export async function updateStatus({ tenantId, organizationId, status }, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE organizations SET status = ? WHERE tenant_id = ? AND id = ?',
    [status, tenantId, organizationId],
  );

  return result.affectedRows;
}

export async function remove({ tenantId, organizationId }, connection) {
  const [result] = await executor(connection).execute(
    'DELETE FROM organizations WHERE tenant_id = ? AND id = ?',
    [tenantId, organizationId],
  );

  return result.affectedRows;
}

// 移动组织后整树改写 path 与 level，不依赖递归 CTE
export async function rewriteSubtreePaths(connection, tenantId, updates) {
  if (updates.length === 0) return;

  const ids = updates.map((item) => item.id);
  const casePath = updates.map(() => 'WHEN ? THEN ?').join(' ');
  const caseLevel = updates.map(() => 'WHEN ? THEN ?').join(' ');
  const pathParams = updates.flatMap((item) => [item.id, item.path]);
  const levelParams = updates.flatMap((item) => [item.id, item.level]);
  const placeholders = ids.map(() => '?').join(', ');

  await connection.execute(
    `UPDATE organizations
        SET path = CASE id ${casePath} END,
            level = CASE id ${caseLevel} END
      WHERE tenant_id = ? AND id IN (${placeholders})`,
    [...pathParams, ...levelParams, tenantId, ...ids],
  );
}
