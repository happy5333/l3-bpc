import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

const DIMENSION_SELECT = `SELECT d.id, d.tenant_id, d.code, d.name, d.has_level, d.note, d.sort_order,
       d.created_by, d.updated_by, d.created_at, d.updated_at,
       (SELECT COUNT(*) FROM budget_dimension_members m
         WHERE m.tenant_id = d.tenant_id AND m.dimension_id = d.id) AS member_count
  FROM budget_dimensions d`;

const MEMBER_SELECT = `SELECT m.id, m.tenant_id, m.dimension_id, m.member_code, m.member_name,
       m.parent_id, p.member_name AS parent_name, m.status, m.sort_order,
       m.created_by, m.updated_by, m.created_at, m.updated_at
  FROM budget_dimension_members m
  LEFT JOIN budget_dimension_members p
         ON p.tenant_id = m.tenant_id AND p.id = m.parent_id`;

function mapDimensionRow(row) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    code: row.code,
    name: row.name,
    hasLevel: !!row.has_level,
    note: row.note ?? null,
    sortOrder: row.sort_order,
    memberCount: Number(row.member_count ?? 0),
    createdBy: row.created_by ?? null,
    updatedBy: row.updated_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMemberRow(row) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    dimensionId: row.dimension_id,
    memberCode: row.member_code,
    memberName: row.member_name,
    parentId: row.parent_id ?? null,
    parentName: row.parent_name ?? null,
    status: row.status,
    sortOrder: row.sort_order,
    createdBy: row.created_by ?? null,
    updatedBy: row.updated_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listDimensions({ tenantId, keyword, limit = 200 }, connection) {
  const where = ['d.tenant_id = ?'];
  const params = [tenantId];

  if (keyword) {
    where.push('(d.code LIKE ? OR d.name LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`);
  }

  const [rows] = await executor(connection).execute(
    `${DIMENSION_SELECT}
      WHERE ${where.join(' AND ')}
      ORDER BY d.sort_order ASC, d.id ASC
      LIMIT ?`,
    [...params, limit],
  );

  return rows.map(mapDimensionRow);
}

export async function findDimensionById(tenantId, id, connection) {
  const [rows] = await executor(connection).execute(
    `${DIMENSION_SELECT} WHERE d.tenant_id = ? AND d.id = ? LIMIT 1`,
    [tenantId, id],
  );

  return rows[0] ? mapDimensionRow(rows[0]) : null;
}

export async function findDimensionByCode(tenantId, code, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id FROM budget_dimensions WHERE tenant_id = ? AND code = ? LIMIT 1',
    [tenantId, code],
  );

  return rows[0] ? rows[0].id : null;
}

export async function createDimension(
  { tenantId, code, name, hasLevel, note, sortOrder, createdBy },
  connection,
) {
  const [result] = await executor(connection).execute(
    `INSERT INTO budget_dimensions (tenant_id, code, name, has_level, note, sort_order, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [tenantId, code, name, hasLevel ? 1 : 0, note ?? null, sortOrder ?? 0, createdBy ?? null],
  );

  return result.insertId;
}

export async function listMembers(
  { tenantId, dimensionId, keyword, status, limit, offset },
  connection,
) {
  const where = ['m.tenant_id = ?', 'm.dimension_id = ?'];
  const params = [tenantId, dimensionId];

  if (keyword) {
    where.push('(m.member_code LIKE ? OR m.member_name LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`);
  }
  if (status) {
    where.push('m.status = ?');
    params.push(status);
  }

  const [countRows] = await executor(connection).execute(
    `SELECT COUNT(*) AS total FROM budget_dimension_members m WHERE ${where.join(' AND ')}`,
    params,
  );

  const [rows] = await executor(connection).execute(
    `${MEMBER_SELECT}
      WHERE ${where.join(' AND ')}
      ORDER BY m.sort_order ASC, m.id ASC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  return { items: rows.map(mapMemberRow), total: Number(countRows[0].total) };
}

export async function findMemberById(tenantId, dimensionId, memberId, connection) {
  const [rows] = await executor(connection).execute(
    `${MEMBER_SELECT} WHERE m.tenant_id = ? AND m.dimension_id = ? AND m.id = ? LIMIT 1`,
    [tenantId, dimensionId, memberId],
  );

  return rows[0] ? mapMemberRow(rows[0]) : null;
}

export async function findMemberByCode(tenantId, dimensionId, memberCode, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id FROM budget_dimension_members WHERE tenant_id = ? AND dimension_id = ? AND member_code = ? LIMIT 1',
    [tenantId, dimensionId, memberCode],
  );

  return rows[0] ? rows[0].id : null;
}

export async function countMemberChildren(tenantId, memberId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT COUNT(*) AS total FROM budget_dimension_members WHERE tenant_id = ? AND parent_id = ?',
    [tenantId, memberId],
  );

  return Number(rows[0].total);
}

/** 引用该维度编码的预算子项数量与前若干名称（dims 为 JSON 数组） */
export async function countReferencingSubItems(tenantId, dimensionCode, connection) {
  const [rows] = await executor(connection).execute(
    `SELECT COUNT(*) AS total FROM budget_sub_items
      WHERE tenant_id = ? AND JSON_CONTAINS(dims, JSON_QUOTE(?))`,
    [tenantId, dimensionCode],
  );

  return Number(rows[0].total);
}

export async function listReferencingSubItemNames(tenantId, dimensionCode, limit = 5, connection) {
  const [rows] = await executor(connection).execute(
    `SELECT name FROM budget_sub_items
      WHERE tenant_id = ? AND JSON_CONTAINS(dims, JSON_QUOTE(?))
      ORDER BY id ASC LIMIT ?`,
    [tenantId, dimensionCode, limit],
  );

  return rows.map((r) => r.name);
}

export async function createMember(
  { tenantId, dimensionId, memberCode, memberName, parentId, status, sortOrder, createdBy },
  connection,
) {
  const [result] = await executor(connection).execute(
    `INSERT INTO budget_dimension_members
       (tenant_id, dimension_id, member_code, member_name, parent_id, status, sort_order, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      tenantId,
      dimensionId,
      memberCode,
      memberName,
      parentId ?? null,
      status ?? 'enabled',
      sortOrder ?? 0,
      createdBy ?? null,
    ],
  );

  return result.insertId;
}

export async function updateMember(
  { tenantId, dimensionId, memberId, memberName, parentId, status, sortOrder, updatedBy },
  connection,
) {
  const [result] = await executor(connection).execute(
    `UPDATE budget_dimension_members
        SET member_name = ?, parent_id = ?, status = ?, sort_order = ?, updated_by = ?
      WHERE tenant_id = ? AND dimension_id = ? AND id = ?`,
    [
      memberName,
      parentId ?? null,
      status,
      sortOrder,
      updatedBy ?? null,
      tenantId,
      dimensionId,
      memberId,
    ],
  );

  return result.affectedRows;
}

export async function updateMemberStatus({ tenantId, dimensionId, memberId, status, updatedBy }, connection) {
  const [result] = await executor(connection).execute(
    `UPDATE budget_dimension_members SET status = ?, updated_by = ?
      WHERE tenant_id = ? AND dimension_id = ? AND id = ?`,
    [status, updatedBy ?? null, tenantId, dimensionId, memberId],
  );

  return result.affectedRows;
}

export async function removeMember({ tenantId, dimensionId, memberId }, connection) {
  const [result] = await executor(connection).execute(
    'DELETE FROM budget_dimension_members WHERE tenant_id = ? AND dimension_id = ? AND id = ?',
    [tenantId, dimensionId, memberId],
  );

  return result.affectedRows;
}
