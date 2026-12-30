import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

const LINE_TEMPLATE_SELECT = `SELECT id, tenant_id, code, name, budget_type, status, enable_sub, subject_code,
       description, sort_order, created_by, updated_by, created_at, updated_at
  FROM budget_line_templates`;

function mapRow(row) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    code: row.code,
    name: row.name,
    budgetType: row.budget_type,
    status: row.status,
    enableSub: !!row.enable_sub,
    subjectCode: row.subject_code ?? null,
    description: row.description ?? null,
    sortOrder: row.sort_order,
    createdBy: row.created_by ?? null,
    updatedBy: row.updated_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// 分页列表：tenant_id 必带；keyword/status/budgetType 可选
export async function list({ tenantId, keyword, status, budgetType, limit, offset }, connection) {
  const where = ['tenant_id = ?'];
  const params = [tenantId];

  if (keyword) {
    where.push('(code LIKE ? OR name LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`);
  }
  if (status) {
    where.push('status = ?');
    params.push(status);
  }
  if (budgetType) {
    where.push('budget_type = ?');
    params.push(budgetType);
  }

  const [countRows] = await executor(connection).execute(
    `SELECT COUNT(*) AS total FROM budget_line_templates WHERE ${where.join(' AND ')}`,
    params,
  );

  const [rows] = await executor(connection).execute(
    `${LINE_TEMPLATE_SELECT}
      WHERE ${where.join(' AND ')}
      ORDER BY sort_order ASC, id ASC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  return { items: rows.map(mapRow), total: Number(countRows[0].total) };
}

export async function findById(tenantId, lineId, connection) {
  const [rows] = await executor(connection).execute(
    `${LINE_TEMPLATE_SELECT} WHERE tenant_id = ? AND id = ? LIMIT 1`,
    [tenantId, lineId],
  );

  return rows[0] ? mapRow(rows[0]) : null;
}

export async function findByCode(tenantId, code, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id FROM budget_line_templates WHERE tenant_id = ? AND code = ? LIMIT 1',
    [tenantId, code],
  );

  return rows[0] ? { id: rows[0].id } : null;
}

export async function create({ tenantId, code, name, budgetType, subjectCode, description, sortOrder, enableSub, createdBy }, connection) {
  const [result] = await executor(connection).execute(
    `INSERT INTO budget_line_templates (tenant_id, code, name, budget_type, subject_code, description, sort_order, enable_sub, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [tenantId, code, name, budgetType, subjectCode ?? null, description ?? null, sortOrder, enableSub ? 1 : 0, createdBy ?? null],
  );

  return result.insertId;
}

export async function updateInfo({ tenantId, lineId, name, subjectCode, description, sortOrder, enableSub, updatedBy }, connection) {
  const [result] = await executor(connection).execute(
    `UPDATE budget_line_templates
        SET name = ?, subject_code = ?, description = ?, sort_order = ?, enable_sub = ?, updated_by = ?
      WHERE tenant_id = ? AND id = ?`,
    [name, subjectCode ?? null, description ?? null, sortOrder, enableSub ? 1 : 0, updatedBy ?? null, tenantId, lineId],
  );

  return result.affectedRows;
}

export async function updateStatus({ tenantId, lineId, status, updatedBy }, connection) {
  const [result] = await executor(connection).execute(
    `UPDATE budget_line_templates SET status = ?, updated_by = ? WHERE tenant_id = ? AND id = ?`,
    [status, updatedBy ?? null, tenantId, lineId],
  );

  return result.affectedRows;
}
