import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

export async function findByEmail(email, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, email, password_hash, created_at FROM users WHERE email = ? LIMIT 1',
    [email],
  );
  const row = rows[0];

  if (!row) return null;

  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    createdAt: row.created_at,
  };
}

export async function findById(id, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, email, created_at, token_version FROM users WHERE id = ? LIMIT 1',
    [id],
  );
  const row = rows[0];

  if (!row) return null;

  return {
    id: row.id,
    email: row.email,
    createdAt: row.created_at,
    tokenVersion: row.token_version,
  };
}

// 每次 access token 校验时读取（主键查询）：仅取令牌版本，避免把整行读进来
export async function findAuthStateById(id, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, token_version FROM users WHERE id = ? LIMIT 1',
    [id],
  );
  const row = rows[0];

  if (!row) return null;

  return { id: row.id, tokenVersion: row.token_version };
}

// 事务内锁定用户行，用于串行化同一用户的 refresh token 轮换
export async function lockById(id, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id FROM users WHERE id = ? LIMIT 1 FOR UPDATE',
    [id],
  );

  return rows[0] ? { id: rows[0].id } : null;
}

export async function createUser({ email, passwordHash }, connection) {
  const db = executor(connection);
  const [result] = await db.execute(
    'INSERT INTO users (email, password_hash) VALUES (?, ?)',
    [email, passwordHash],
  );

  const [rows] = await db.execute(
    'SELECT id, email, created_at FROM users WHERE id = ? LIMIT 1',
    [result.insertId],
  );
  const row = rows[0];

  return { id: row.id, email: row.email, createdAt: row.created_at };
}

/* ---------------- 系统管理 ---------------- */

function mapSummary(row) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    organizationId: row.organization_id,
    organizationName: row.organization_name ?? null,
    organizationPath: row.organization_path ?? null,
    status: row.status,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
  };
}

const SUMMARY_SELECT = `SELECT u.id, u.email, u.display_name, u.organization_id, u.status, u.last_login_at, u.created_at,
         o.name AS organization_name, o.path AS organization_path
  FROM users u
  LEFT JOIN organizations o ON o.tenant_id = u.tenant_id AND o.id = u.organization_id`;

// 认证链路：登录与刷新令牌校验都需要租户、状态字段
export async function findAuthAccountByEmail(email, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, tenant_id, email, password_hash, status, created_at, token_version FROM users WHERE email = ? LIMIT 1',
    [email],
  );
  const row = rows[0];

  if (!row) return null;

  return {
    id: row.id,
    tenantId: row.tenant_id,
    email: row.email,
    passwordHash: row.password_hash,
    status: row.status,
    createdAt: row.created_at,
    tokenVersion: row.token_version,
  };
}

export async function findAuthAccountById(id, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, tenant_id, email, password_hash, status FROM users WHERE id = ? LIMIT 1',
    [id],
  );
  const row = rows[0];

  if (!row) return null;

  return {
    id: row.id,
    tenantId: row.tenant_id,
    email: row.email,
    passwordHash: row.password_hash,
    status: row.status,
  };
}

export async function findAccountById(id, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, tenant_id, email, display_name, organization_id, status, created_at, last_login_at, token_version FROM users WHERE id = ? LIMIT 1',
    [id],
  );
  const row = rows[0];

  if (!row) return null;

  return {
    id: row.id,
    tenantId: row.tenant_id,
    email: row.email,
    displayName: row.display_name,
    organizationId: row.organization_id,
    status: row.status,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
    tokenVersion: row.token_version,
  };
}

export async function touchLastLoginAt(id, connection) {
  await executor(connection).execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [id]);
}

export async function findInTenant(tenantId, id, connection) {
  const [rows] = await executor(connection).execute(
    `${SUMMARY_SELECT} WHERE u.tenant_id = ? AND u.id = ? LIMIT 1`,
    [tenantId, id],
  );

  return rows[0] ? mapSummary(rows[0]) : null;
}

export async function lockInTenant(tenantId, id, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id FROM users WHERE tenant_id = ? AND id = ? LIMIT 1 FOR UPDATE',
    [tenantId, id],
  );

  return rows[0] ? { id: rows[0].id } : null;
}

function buildListFilters({ tenantId, keyword, status, roleId, organizationId, organizationPath }) {
  const where = ['u.tenant_id = ?'];
  const params = [tenantId];

  if (keyword) {
    where.push('(u.email LIKE ? OR u.display_name LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`);
  }

  if (status) {
    where.push('u.status = ?');
    params.push(status);
  }

  if (roleId) {
    where.push('EXISTS (SELECT 1 FROM user_roles ur WHERE ur.tenant_id = u.tenant_id AND ur.user_id = u.id AND ur.role_id = ?)');
    params.push(roleId);
  }

  if (organizationId) {
    where.push('u.organization_id = ?');
    params.push(organizationId);
  }

  if (organizationPath) {
    where.push('EXISTS (SELECT 1 FROM organizations org WHERE org.tenant_id = u.tenant_id AND org.id = u.organization_id AND org.path LIKE ?)');
    params.push(`${organizationPath}%`);
  }

  return { where: where.join(' AND '), params };
}

export async function list({ tenantId, keyword, status, roleId, organizationId, organizationPath, page, pageSize }, connection) {
  const { where, params } = buildListFilters({ tenantId, keyword, status, roleId, organizationId, organizationPath });
  const [rows] = await executor(connection).execute(
    `${SUMMARY_SELECT} WHERE ${where} ORDER BY u.id DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );

  return rows.map(mapSummary);
}

export async function count({ tenantId, keyword, status, roleId, organizationId, organizationPath }, connection) {
  const { where, params } = buildListFilters({ tenantId, keyword, status, roleId, organizationId, organizationPath });
  const [rows] = await executor(connection).execute(
    `SELECT COUNT(*) AS total FROM users u WHERE ${where}`,
    params,
  );

  return Number(rows[0].total);
}

export async function createSystemUser(
  { tenantId, email, passwordHash, displayName, organizationId, status },
  connection,
) {
  const db = executor(connection);
  const [result] = await db.execute(
    'INSERT INTO users (tenant_id, email, password_hash, display_name, organization_id, status) VALUES (?, ?, ?, ?, ?, ?)',
    [tenantId, email, passwordHash, displayName, organizationId ?? null, status],
  );

  return result.insertId;
}

export async function updateProfile({ tenantId, id, displayName, organizationId, status }, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE users SET display_name = ?, organization_id = ?, status = ? WHERE tenant_id = ? AND id = ?',
    [displayName, organizationId ?? null, status, tenantId, id],
  );

  return result.affectedRows;
}

// 改密同时递增 token_version，令此前签发的 access token 立即失效
export async function updatePasswordHash({ tenantId, id, passwordHash }, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE tenant_id = ? AND id = ?',
    [passwordHash, tenantId, id],
  );

  return result.affectedRows;
}

// 找回密码链路（无租户上下文，按主键更新），同时递增 token_version 令旧 access token 立即失效
export async function resetPassword({ id, passwordHash }, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?',
    [passwordHash, id],
  );

  return result.affectedRows;
}

export async function countByOrganization(tenantId, organizationId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT COUNT(*) AS total FROM users WHERE tenant_id = ? AND organization_id = ?',
    [tenantId, organizationId],
  );

  return Number(rows[0].total);
}

export async function countEnabledByRole(tenantId, roleCode, connection) {
  const [rows] = await executor(connection).execute(
    `SELECT COUNT(DISTINCT u.id) AS total
       FROM users u
       JOIN user_roles ur ON ur.tenant_id = u.tenant_id AND ur.user_id = u.id
       JOIN roles r ON r.tenant_id = ur.tenant_id AND r.id = ur.role_id
      WHERE u.tenant_id = ? AND u.status = 'enabled' AND r.code = ?`,
    [tenantId, roleCode],
  );

  return Number(rows[0].total);
}
