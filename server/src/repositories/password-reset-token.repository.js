import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

// 对外返回的领域对象不含 tokenHash：摘要只作为查询入参出现
function mapToken(row) {
  return {
    id: row.id,
    userId: row.user_id,
    expiresAt: row.expires_at,
    usedAt: row.used_at,
    createdAt: row.created_at,
  };
}

export async function create({ userId, tokenHash, ttlMinutes, requestedIp }, connection) {
  const db = executor(connection);
  const [result] = await db.execute(
    'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, requested_ip) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE), ?)',
    [userId, tokenHash, ttlMinutes, requestedIp ?? ''],
  );

  const [rows] = await db.execute(
    'SELECT id, user_id, expires_at, used_at, created_at FROM password_reset_tokens WHERE id = ? LIMIT 1',
    [result.insertId],
  );

  return mapToken(rows[0]);
}

export async function findByHash(tokenHash, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, user_id, expires_at, used_at, created_at, (expires_at <= UTC_TIMESTAMP()) AS is_expired FROM password_reset_tokens WHERE token_hash = ? LIMIT 1',
    [tokenHash],
  );
  const row = rows[0];

  if (!row) return null;

  return { ...mapToken(row), isExpired: Boolean(row.is_expired) };
}

// 条件更新是唯一胜负裁决：并发提交同一令牌时只有一次 affectedRows = 1
export async function consume(tokenHash, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()',
    [tokenHash],
  );

  return result.affectedRows;
}

// 新申请作废该用户此前未使用的令牌
export async function invalidateByUserId(userId, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL',
    [userId],
  );

  return result.affectedRows;
}

export async function deleteExpired(connection) {
  const [result] = await executor(connection).execute(
    'DELETE FROM password_reset_tokens WHERE expires_at <= UTC_TIMESTAMP()',
  );

  return result.affectedRows;
}
