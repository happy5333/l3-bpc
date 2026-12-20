import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

export async function create({ userId, tokenHash, ttlDays }, connection) {
  await executor(connection).execute(
    'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? DAY))',
    [userId, tokenHash, ttlDays],
  );
}

export async function findByHash(tokenHash, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, user_id, token_hash, expires_at, revoked_at, (expires_at <= UTC_TIMESTAMP()) AS is_expired FROM refresh_tokens WHERE token_hash = ? LIMIT 1',
    [tokenHash],
  );
  const row = rows[0];

  if (!row) return null;

  return {
    id: row.id,
    userId: row.user_id,
    tokenHash: row.token_hash,
    expiresAt: row.expires_at,
    isExpired: Boolean(row.is_expired),
    revokedAt: row.revoked_at,
  };
}

export async function findByHashForUpdate(tokenHash, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, user_id, token_hash, expires_at, revoked_at, (expires_at <= UTC_TIMESTAMP()) AS is_expired FROM refresh_tokens WHERE token_hash = ? LIMIT 1 FOR UPDATE',
    [tokenHash],
  );
  const row = rows[0];

  if (!row) return null;

  return {
    id: row.id,
    userId: row.user_id,
    tokenHash: row.token_hash,
    expiresAt: row.expires_at,
    isExpired: Boolean(row.is_expired),
    revokedAt: row.revoked_at,
  };
}

export async function consume(tokenHash, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > UTC_TIMESTAMP()',
    [tokenHash],
  );

  return result.affectedRows;
}

export async function deleteExpired(connection) {
  const [result] = await executor(connection).execute(
    'DELETE FROM refresh_tokens WHERE expires_at <= UTC_TIMESTAMP()',
  );

  return result.affectedRows;
}

export async function deleteByHash(tokenHash, connection) {
  const [result] = await executor(connection).execute(
    'DELETE FROM refresh_tokens WHERE token_hash = ?',
    [tokenHash],
  );

  return result.affectedRows;
}

// 找回密码成功后物理删除该用户全部会话：置 revoked 会让旧令牌下次刷新命中 reuse 检测，
// 可能连带吊销用户重新登录后的新会话
export async function deleteAllByUserId(userId, connection) {
  const [result] = await executor(connection).execute(
    'DELETE FROM refresh_tokens WHERE user_id = ?',
    [userId],
  );

  return result.affectedRows;
}

export async function revokeAllByUserId(userId, connection) {
  await executor(connection).execute(
    'UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND revoked_at IS NULL',
    [userId],
  );
}
