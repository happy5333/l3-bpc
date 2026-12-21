import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

const ROLE_SELECT = `SELECT r.id, r.tenant_id, r.code, r.name, r.description, r.is_built_in, r.status,
         r.base_scope, r.default_dimension_policy, r.config_version, r.created_at, r.updated_at,
         (SELECT COUNT(*) FROM user_roles ur WHERE ur.tenant_id = r.tenant_id AND ur.role_id = r.id) AS user_count,
         (SELECT COUNT(*) FROM role_dimension_rules rd WHERE rd.tenant_id = r.tenant_id AND rd.role_id = r.id) AS dimension_count
    FROM roles r`;

function mapRole(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    isBuiltIn: Boolean(row.is_built_in),
    status: row.status,
    baseScope: row.base_scope,
    defaultDimensionPolicy: row.default_dimension_policy,
    configVersion: row.config_version,
    userCount: Number(row.user_count ?? 0),
    dimensionCount: Number(row.dimension_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function buildFilters({ tenantId, keyword, status }) {
  const where = ['r.tenant_id = ?'];
  const params = [tenantId];

  if (keyword) {
    where.push('(r.name LIKE ? OR r.code LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`);
  }

  if (status) {
    where.push('r.status = ?');
    params.push(status);
  }

  return { where: where.join(' AND '), params };
}

export async function list({ tenantId, keyword, status, page, pageSize }, connection) {
  const { where, params } = buildFilters({ tenantId, keyword, status });
  const [rows] = await executor(connection).execute(
    `${ROLE_SELECT} WHERE ${where} ORDER BY r.is_built_in DESC, r.id ASC LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );

  return rows.map(mapRole);
}

export async function count({ tenantId, keyword, status }, connection) {
  const { where, params } = buildFilters({ tenantId, keyword, status });
  const [rows] = await executor(connection).execute(
    `SELECT COUNT(*) AS total FROM roles r WHERE ${where}`,
    params,
  );

  return Number(rows[0].total);
}

export async function findById(tenantId, roleId, connection) {
  const [rows] = await executor(connection).execute(
    `${ROLE_SELECT} WHERE r.tenant_id = ? AND r.id = ? LIMIT 1`,
    [tenantId, roleId],
  );

  return rows[0] ? mapRole(rows[0]) : null;
}

export async function findByIds(tenantId, roleIds, connection) {
  if (roleIds.length === 0) return [];

  const placeholders = roleIds.map(() => '?').join(', ');
  const [rows] = await executor(connection).execute(
    `${ROLE_SELECT} WHERE r.tenant_id = ? AND r.id IN (${placeholders}) ORDER BY r.id`,
    [tenantId, ...roleIds],
  );

  return rows.map(mapRole);
}

export async function findByCode(tenantId, code, connection) {
  const [rows] = await executor(connection).execute(
    `${ROLE_SELECT} WHERE r.tenant_id = ? AND r.code = ? LIMIT 1`,
    [tenantId, code],
  );

  return rows[0] ? mapRole(rows[0]) : null;
}

export async function lockById(tenantId, roleId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, code, is_built_in, config_version FROM roles WHERE tenant_id = ? AND id = ? LIMIT 1 FOR UPDATE',
    [tenantId, roleId],
  );
  const row = rows[0];

  return row
    ? {
        id: row.id,
        code: row.code,
        isBuiltIn: Boolean(row.is_built_in),
        configVersion: row.config_version,
      }
    : null;
}

// 权限判定只认启用角色；关闭的角色不下发任何权限
export async function findEnabledRolesByUserId(tenantId, userId, connection) {
  const [rows] = await executor(connection).execute(
    `SELECT r.id, r.code, r.name, r.base_scope, r.default_dimension_policy, r.is_built_in
       FROM roles r
       JOIN user_roles ur ON ur.tenant_id = r.tenant_id AND ur.role_id = r.id
      WHERE r.tenant_id = ? AND ur.user_id = ? AND r.status = 'enabled'
      ORDER BY r.is_built_in DESC, r.id ASC`,
    [tenantId, userId],
  );

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    baseScope: row.base_scope,
    defaultDimensionPolicy: row.default_dimension_policy,
    isBuiltIn: Boolean(row.is_built_in),
  }));
}

export async function listByUserId(tenantId, userId, connection) {
  const [rows] = await executor(connection).execute(
    `SELECT r.id, r.code, r.name, r.status, r.base_scope, r.is_built_in
       FROM roles r
       JOIN user_roles ur ON ur.tenant_id = r.tenant_id AND ur.role_id = r.id
      WHERE r.tenant_id = ? AND ur.user_id = ?
      ORDER BY r.is_built_in DESC, r.id ASC`,
    [tenantId, userId],
  );

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    status: row.status,
    baseScope: row.base_scope,
    isBuiltIn: Boolean(row.is_built_in),
  }));
}

export async function create({ tenantId, code, name, description, baseScope, defaultDimensionPolicy }, connection) {
  const db = executor(connection);
  const [result] = await db.execute(
    `INSERT INTO roles (tenant_id, code, name, description, base_scope, default_dimension_policy)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [tenantId, code, name, description, baseScope, defaultDimensionPolicy],
  );

  return result.insertId;
}

export async function updateInfo({ tenantId, roleId, name, description }, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE roles SET name = ?, description = ? WHERE tenant_id = ? AND id = ?',
    [name, description, tenantId, roleId],
  );

  return result.affectedRows;
}

export async function updateStatus({ tenantId, roleId, status }, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE roles SET status = ? WHERE tenant_id = ? AND id = ?',
    [status, tenantId, roleId],
  );

  return result.affectedRows;
}

export async function remove({ tenantId, roleId }, connection) {
  const [result] = await executor(connection).execute(
    'DELETE FROM roles WHERE tenant_id = ? AND id = ?',
    [tenantId, roleId],
  );

  return result.affectedRows;
}

// L3-BPC-SPEC-005 整体保存：base_scope、默认策略与版本号只允许在此处写入
export async function updateConfig(
  { tenantId, roleId, baseScope, defaultDimensionPolicy, expectedVersion },
  connection,
) {
  const [result] = await executor(connection).execute(
    `UPDATE roles
        SET base_scope = ?, default_dimension_policy = ?, config_version = config_version + 1
      WHERE tenant_id = ? AND id = ? AND config_version = ?`,
    [baseScope, defaultDimensionPolicy, tenantId, roleId, expectedVersion],
  );

  return result.affectedRows;
}

export async function findVersion(tenantId, roleId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT config_version FROM roles WHERE tenant_id = ? AND id = ? LIMIT 1',
    [tenantId, roleId],
  );

  return rows[0] ? rows[0].config_version : null;
}
