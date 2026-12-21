import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

let pool;
let deleteExpired;

before(async () => {
  ({ pool } = await import('../../src/db/pool.js'));
  ({ deleteExpired } = await import('../../src/repositories/refresh-token.repository.js'));
});

after(async () => {
  if (pool) {
    await pool.execute('DELETE FROM users WHERE email LIKE ?', ['cleanup-%@example.test']);
    await pool.end();
  }
});

test('定时清理：只删除已过期的 refresh token，未过期记录保留', async () => {
  const email = `cleanup-${Date.now()}@example.test`;
  const expiredHash = randomBytes(32).toString('hex');
  const activeHash = randomBytes(32).toString('hex');

  const [user] = await pool.execute('INSERT INTO users (email, password_hash) VALUES (?, ?)', [
    email,
    'x'.repeat(60),
  ]);

  await pool.execute(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES
      (?, ?, UTC_TIMESTAMP() - INTERVAL 1 MINUTE),
      (?, ?, UTC_TIMESTAMP() + INTERVAL 1 DAY)`,
    [user.insertId, expiredHash, user.insertId, activeHash],
  );

  const deleted = await deleteExpired();

  assert.ok(deleted >= 1);

  const [rows] = await pool.execute(
    'SELECT token_hash FROM refresh_tokens WHERE token_hash IN (?, ?)',
    [expiredHash, activeHash],
  );

  assert.deepEqual(
    rows.map((row) => row.token_hash),
    [activeHash],
  );

  await pool.execute('DELETE FROM users WHERE id = ?', [user.insertId]);
});
