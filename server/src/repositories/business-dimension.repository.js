import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

export async function listDimensions({ tenantId, keyword }, connection) {
  const pattern = `%${keyword ?? ''}%`;
  const [rows] = await executor(connection).execute(
    `SELECT d.id, d.code, d.name_key, d.description_key, d.sort_order, d.is_enabled,
            (SELECT COUNT(*) FROM business_dimension_values v
              WHERE v.tenant_id = d.tenant_id AND v.dimension_id = d.id AND v.is_enabled = 1) AS value_count,
            (SELECT COUNT(*) FROM business_dimension_values v
              WHERE v.tenant_id = d.tenant_id AND v.dimension_id = d.id AND v.is_enabled = 1
                AND (v.code LIKE ? OR v.label LIKE ?)) AS matched_value_count
       FROM business_dimensions d
      WHERE d.tenant_id = ? AND d.is_enabled = 1
      ORDER BY d.sort_order, d.id`,
    [pattern, pattern, tenantId],
  );

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    nameKey: row.name_key,
    descriptionKey: row.description_key,
    sortOrder: row.sort_order,
    isEnabled: Boolean(row.is_enabled),
    valueCount: Number(row.value_count),
    matchedValueCount: Number(row.matched_value_count),
  }));
}

export async function findByCode(tenantId, code, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, code, name_key, description_key, is_enabled FROM business_dimensions WHERE tenant_id = ? AND code = ? LIMIT 1',
    [tenantId, code],
  );
  const row = rows[0];

  return row
    ? {
        id: row.id,
        code: row.code,
        nameKey: row.name_key,
        descriptionKey: row.description_key,
        isEnabled: Boolean(row.is_enabled),
      }
    : null;
}

export async function findById(tenantId, dimensionId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, code, name_key, is_enabled FROM business_dimensions WHERE tenant_id = ? AND id = ? LIMIT 1',
    [tenantId, dimensionId],
  );
  const row = rows[0];

  return row
    ? { id: row.id, code: row.code, nameKey: row.name_key, isEnabled: Boolean(row.is_enabled) }
    : null;
}

function buildValueFilters({ tenantId, dimensionId, keyword }) {
  const where = ['tenant_id = ?', 'dimension_id = ?'];
  const params = [tenantId, dimensionId];

  if (keyword) {
    where.push('(code LIKE ? OR label LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`);
  }

  return { where: where.join(' AND '), params };
}

export async function listValues({ tenantId, dimensionId, keyword, page, pageSize }, connection) {
  const { where, params } = buildValueFilters({ tenantId, dimensionId, keyword });
  const [rows] = await executor(connection).execute(
    `SELECT id, code, label, sort_order FROM business_dimension_values
      WHERE ${where} AND is_enabled = 1
      ORDER BY sort_order, id
      LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    label: row.label,
    sortOrder: row.sort_order,
  }));
}

export async function countValues({ tenantId, dimensionId, keyword }, connection) {
  const { where, params } = buildValueFilters({ tenantId, dimensionId, keyword });
  const [rows] = await executor(connection).execute(
    `SELECT COUNT(*) AS total FROM business_dimension_values WHERE ${where} AND is_enabled = 1`,
    params,
  );

  return Number(rows[0].total);
}

export async function findValuesByCodes({ tenantId, dimensionId, codes }, connection) {
  if (codes.length === 0) return [];

  const placeholders = codes.map(() => '?').join(', ');
  const [rows] = await executor(connection).execute(
    `SELECT id, code, is_enabled FROM business_dimension_values
      WHERE tenant_id = ? AND dimension_id = ? AND code IN (${placeholders})`,
    [tenantId, dimensionId, ...codes],
  );

  return rows.map((row) => ({ id: row.id, code: row.code, isEnabled: Boolean(row.is_enabled) }));
}

export async function listValuesByIds(tenantId, valueIds, connection) {
  if (valueIds.length === 0) return [];

  const placeholders = valueIds.map(() => '?').join(', ');
  const [rows] = await executor(connection).execute(
    `SELECT v.id, v.code, v.label, v.dimension_id
       FROM business_dimension_values v
      WHERE v.tenant_id = ? AND v.id IN (${placeholders})
      ORDER BY v.sort_order, v.id`,
    [tenantId, ...valueIds],
  );

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    label: row.label,
    dimensionId: row.dimension_id,
  }));
}
