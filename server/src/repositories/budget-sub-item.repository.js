import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

const SUB_ITEM_SELECT = `SELECT id, tenant_id, line_template_id, code, name, unit, fill_mode,
       dims, standard_id, required, in_total, status, referenced, sort_order, description,
       created_by, updated_by, created_at, updated_at
  FROM budget_sub_items`;

function parseDims(raw) {
  if (raw == null) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const v = JSON.parse(raw);
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapRow(row) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    lineTemplateId: row.line_template_id,
    code: row.code,
    name: row.name,
    unit: row.unit,
    fillMode: row.fill_mode,
    dims: parseDims(row.dims),
    standardId: row.standard_id ?? null,
    required: !!row.required,
    inTotal: !!row.in_total,
    status: row.status,
    referenced: !!row.referenced,
    sortOrder: row.sort_order,
    description: row.description ?? null,
    createdBy: row.created_by ?? null,
    updatedBy: row.updated_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function list({ tenantId, lineTemplateId, keyword, status, limit, offset }, connection) {
  const where = ['tenant_id = ?', 'line_template_id = ?'];
  const params = [tenantId, lineTemplateId];

  if (keyword) {
    where.push('(code LIKE ? OR name LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`);
  }
  if (status) {
    where.push('status = ?');
    params.push(status);
  }

  const [countRows] = await executor(connection).execute(
    `SELECT COUNT(*) AS total FROM budget_sub_items WHERE ${where.join(' AND ')}`,
    params,
  );

  const [rows] = await executor(connection).execute(
    `${SUB_ITEM_SELECT}
      WHERE ${where.join(' AND ')}
      ORDER BY sort_order ASC, id ASC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  return { items: rows.map(mapRow), total: Number(countRows[0].total) };
}

export async function countByLine(tenantId, lineTemplateId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT COUNT(*) AS total FROM budget_sub_items WHERE tenant_id = ? AND line_template_id = ?',
    [tenantId, lineTemplateId],
  );
  return Number(rows[0].total);
}

export async function findById(tenantId, id, connection) {
  const [rows] = await executor(connection).execute(
    `${SUB_ITEM_SELECT} WHERE tenant_id = ? AND id = ? LIMIT 1`,
    [tenantId, id],
  );

  return rows[0] ? mapRow(rows[0]) : null;
}

export async function create(
  {
    tenantId,
    lineTemplateId,
    code,
    name,
    unit,
    fillMode,
    dims,
    standardId,
    required,
    inTotal,
    sortOrder,
    description,
    createdBy,
  },
  connection,
) {
  const [result] = await executor(connection).execute(
    `INSERT INTO budget_sub_items
       (tenant_id, line_template_id, code, name, unit, fill_mode, dims, standard_id,
        required, in_total, sort_order, description, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      tenantId,
      lineTemplateId,
      code,
      name,
      unit,
      fillMode,
      JSON.stringify(dims ?? []),
      standardId ?? null,
      required ? 1 : 0,
      inTotal === false ? 0 : 1,
      sortOrder ?? 0,
      description ?? null,
      createdBy ?? null,
    ],
  );

  return result.insertId;
}

export async function updateInfo(
  {
    tenantId,
    id,
    name,
    unit,
    fillMode,
    dims,
    standardId,
    required,
    inTotal,
    sortOrder,
    description,
    updatedBy,
  },
  connection,
) {
  const [result] = await executor(connection).execute(
    `UPDATE budget_sub_items
        SET name = ?, unit = ?, fill_mode = ?, dims = ?, standard_id = ?,
            required = ?, in_total = ?, sort_order = ?, description = ?, updated_by = ?
      WHERE tenant_id = ? AND id = ?`,
    [
      name,
      unit,
      fillMode,
      JSON.stringify(dims ?? []),
      standardId ?? null,
      required ? 1 : 0,
      inTotal ? 1 : 0,
      sortOrder,
      description ?? null,
      updatedBy ?? null,
      tenantId,
      id,
    ],
  );

  return result.affectedRows;
}

export async function updateStatus({ tenantId, id, status, updatedBy }, connection) {
  const [result] = await executor(connection).execute(
    `UPDATE budget_sub_items SET status = ?, updated_by = ? WHERE tenant_id = ? AND id = ?`,
    [status, updatedBy ?? null, tenantId, id],
  );

  return result.affectedRows;
}

export async function remove({ tenantId, id }, connection) {
  const [result] = await executor(connection).execute(
    'DELETE FROM budget_sub_items WHERE tenant_id = ? AND id = ?',
    [tenantId, id],
  );

  return result.affectedRows;
}
