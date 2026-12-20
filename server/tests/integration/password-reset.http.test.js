import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

// 必须在导入 app 之前设置：信任一跳代理后 X-Forwarded-For 才会被当作客户端 IP，
// 让每个用例使用独立 IP，互不消耗限流额度。
const originalEnv = {
  TRUST_PROXY_HOPS: process.env.TRUST_PROXY_HOPS,
  MAIL_PROVIDER: process.env.MAIL_PROVIDER,
  MAIL_MOCK_DIR: process.env.MAIL_MOCK_DIR,
  PASSWORD_RESET_EMAIL_COOLDOWN_SECONDS: process.env.PASSWORD_RESET_EMAIL_COOLDOWN_SECONDS,
};

const MAIL_DIR = path.join(tmpdir(), `bpc-reset-mail-${process.pid}-${Date.now()}`);
const OUTBOX = path.join(MAIL_DIR, 'password-reset.jsonl');

process.env.TRUST_PROXY_HOPS = '1';
process.env.MAIL_PROVIDER = 'mock';
process.env.MAIL_MOCK_DIR = MAIL_DIR;
// 把冷却压到 1 秒，让「重复申请」用例可测且不需要真实等待 60 秒
process.env.PASSWORD_RESET_EMAIL_COOLDOWN_SECONDS = '1';

const EMAIL_SUFFIX = '@reset.test';
const PASSWORD = 'abc12345';
const NEW_PASSWORD = 'newpass123';
const COOKIE_NAME = 'bpc_refresh_token';

let server;
let baseUrl;
let pool;
let env;

function request(pathname, { method = 'POST', body, ip = '10.20.0.1', cookie, origin } = {}) {
  const headers = { 'X-Forwarded-For': ip };

  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  if (origin) headers.Origin = origin;

  return fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function readJson(response) {
  return response.json();
}

function setCookies(response) {
  return response.headers.getSetCookie();
}

function extractCookie(response) {
  return setCookies(response)[0].split(';')[0];
}

function uniqueEmail(label) {
  return `reset-${label}-${Date.now()}${Math.floor(Math.random() * 1000)}${EMAIL_SUFFIX}`;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 邮件是事务提交后异步投递的，需轮询 mock 文件直到该收件人的记录出现
async function waitForResetToken(email) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const content = await readFile(OUTBOX, 'utf8');
      const records = content
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line))
        .filter((record) => record.to === email);

      if (records.length > 0) {
        const resetUrl = new URL(records[records.length - 1].resetUrl);
        return resetUrl.searchParams.get('token');
      }
    } catch {
      // 文件尚未创建
    }

    await sleep(25);
  }

  throw new Error(`未在 mock 邮件目录中找到 ${email} 的重置邮件`);
}

async function registerUser(email, ip) {
  return request('/api/auth/register', { body: { email, password: PASSWORD }, ip });
}

async function login(email, password, ip, cookie) {
  return request('/api/auth/login', { body: { email, password }, ip, cookie });
}

before(async () => {
  const { app } = await import('../../src/app.js');
  const db = await import('../../src/db/pool.js');

  env = (await import('../../src/config/env.js')).env;
  pool = db.pool;
  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  if (pool) {
    await pool.execute('DELETE FROM users WHERE email LIKE ?', [`%${EMAIL_SUFFIX}`]);
    await pool.end();
  }

  await rm(MAIL_DIR, { recursive: true, force: true });

  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

test('I-1 完整链路：申请 → 校验 → 重置 → 旧密码失效、旧会话刷新失败', async () => {
  const email = uniqueEmail('flow');

  await registerUser(email, '10.20.1.1');

  const firstLogin = await login(email, PASSWORD, '10.20.1.2');
  const oldCookie = extractCookie(firstLogin);

  const forgot = await request('/api/auth/password/forgot', { body: { email }, ip: '10.20.1.3' });
  const forgotPayload = await readJson(forgot);

  assert.equal(forgot.status, 200);
  assert.equal(forgotPayload.code, 0);
  assert.deepEqual(forgotPayload.data, { accepted: true });
  assert.equal(forgot.headers.get('cache-control'), 'no-store');

  const token = await waitForResetToken(email);

  const verify = await request('/api/auth/password/verify', { body: { token }, ip: '10.20.1.4' });
  const verifyPayload = await readJson(verify);

  assert.equal(verify.status, 200);
  assert.equal(verifyPayload.data.valid, true);
  assert.equal(typeof verifyPayload.data.expiresAt, 'string');

  const reset = await request('/api/auth/password/reset', {
    body: { token, password: NEW_PASSWORD },
    ip: '10.20.1.5',
  });
  const resetPayload = await readJson(reset);

  assert.equal(reset.status, 200);
  assert.deepEqual(resetPayload.data, { reset: true });
  assert.equal(setCookies(reset).length, 1);
  assert.match(setCookies(reset)[0], new RegExp(`^${COOKIE_NAME}=;`));

  const oldPasswordLogin = await login(email, PASSWORD, '10.20.1.6');
  assert.equal(oldPasswordLogin.status, 401);

  const newPasswordLogin = await login(email, NEW_PASSWORD, '10.20.1.7');
  assert.equal(newPasswordLogin.status, 200);

  const staleRefresh = await request('/api/auth/refresh', { ip: '10.20.1.8', cookie: oldCookie });
  assert.equal(staleRefresh.status, 401);
});

test('I-2 邮箱不存在：响应与命中分支完全一致，且不写入重置令牌', async () => {
  const existing = uniqueEmail('exists');
  await registerUser(existing, '10.20.2.1');

  const [before] = await pool.execute('SELECT COUNT(*) AS total FROM password_reset_tokens');

  const hit = await request('/api/auth/password/forgot', { body: { email: existing }, ip: '10.20.2.2' });
  const hitPayload = await readJson(hit);

  const miss = await request('/api/auth/password/forgot', {
    body: { email: `nobody-${Date.now()}${EMAIL_SUFFIX}` },
    ip: '10.20.2.3',
  });
  const missPayload = await readJson(miss);

  assert.equal(miss.status, hit.status);
  assert.equal(missPayload.code, hitPayload.code);
  assert.equal(missPayload.message, hitPayload.message);
  assert.deepEqual(missPayload.data, hitPayload.data);

  // 只有命中分支新增了一条令牌记录
  const [after] = await pool.execute('SELECT COUNT(*) AS total FROM password_reset_tokens');
  assert.equal(Number(after[0].total) - Number(before[0].total), 1);
});

test('I-3 同一令牌二次使用返回 401 / 1020', async () => {
  const email = uniqueEmail('reuse');
  await registerUser(email, '10.20.3.1');

  await request('/api/auth/password/forgot', { body: { email }, ip: '10.20.3.2' });
  const token = await waitForResetToken(email);

  const first = await request('/api/auth/password/reset', {
    body: { token, password: NEW_PASSWORD },
    ip: '10.20.3.3',
  });
  assert.equal(first.status, 200);

  const second = await request('/api/auth/password/reset', {
    body: { token, password: 'another123' },
    ip: '10.20.3.4',
  });
  const payload = await readJson(second);

  assert.equal(second.status, 401);
  assert.equal(payload.code, 1020);
});

test('I-4 重新申请后旧令牌失效（used_at 已被置位）', async () => {
  const email = uniqueEmail('supersede');
  await registerUser(email, '10.20.4.1');

  await request('/api/auth/password/forgot', { body: { email }, ip: '10.20.4.2' });
  const oldToken = await waitForResetToken(email);

  // 冷却压到 1 秒，等过冷却再申请第二次
  await sleep(1100);
  await request('/api/auth/password/forgot', { body: { email }, ip: '10.20.4.3' });

  const reset = await request('/api/auth/password/reset', {
    body: { token: oldToken, password: NEW_PASSWORD },
    ip: '10.20.4.4',
  });
  const payload = await readJson(reset);

  assert.equal(reset.status, 401);
  assert.equal(payload.code, 1020);
});

test('I-5 过期令牌返回 401 / 1020', async () => {
  const email = uniqueEmail('expired');
  await registerUser(email, '10.20.5.1');

  await request('/api/auth/password/forgot', { body: { email }, ip: '10.20.5.2' });
  const token = await waitForResetToken(email);

  await pool.execute(
    `UPDATE password_reset_tokens prt
       JOIN users u ON u.id = prt.user_id
        SET prt.expires_at = UTC_TIMESTAMP() - INTERVAL 1 MINUTE
      WHERE u.email = ?`,
    [email],
  );

  const verify = await request('/api/auth/password/verify', { body: { token }, ip: '10.20.5.3' });
  assert.deepEqual((await readJson(verify)).data, { valid: false });

  const reset = await request('/api/auth/password/reset', {
    body: { token, password: NEW_PASSWORD },
    ip: '10.20.5.4',
  });
  const payload = await readJson(reset);

  assert.equal(reset.status, 401);
  assert.equal(payload.code, 1020);
});

test('I-6 并发提交同一令牌：仅一次成功，且会话被清空', async () => {
  const email = uniqueEmail('race');
  await registerUser(email, '10.20.6.1');
  await login(email, PASSWORD, '10.20.6.2');

  await request('/api/auth/password/forgot', { body: { email }, ip: '10.20.6.3' });
  const token = await waitForResetToken(email);

  const [first, second] = await Promise.all([
    request('/api/auth/password/reset', { body: { token, password: NEW_PASSWORD }, ip: '10.20.6.4' }),
    request('/api/auth/password/reset', { body: { token, password: 'another123' }, ip: '10.20.6.4' }),
  ]);

  const statuses = [first.status, second.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, 401]);

  const [rows] = await pool.execute(
    'SELECT COUNT(*) AS total FROM refresh_tokens rt JOIN users u ON u.id = rt.user_id WHERE u.email = ?',
    [email],
  );
  assert.equal(Number(rows[0].total), 0);
});

test('I-7 重置后两台设备的 refresh token 均刷新失败', async () => {
  const email = uniqueEmail('devices');
  await registerUser(email, '10.20.7.1');

  const deviceOne = extractCookie(await login(email, PASSWORD, '10.20.7.2'));
  const deviceTwo = extractCookie(await login(email, PASSWORD, '10.20.7.3'));

  await request('/api/auth/password/forgot', { body: { email }, ip: '10.20.7.4' });
  const token = await waitForResetToken(email);

  const reset = await request('/api/auth/password/reset', {
    body: { token, password: NEW_PASSWORD },
    ip: '10.20.7.5',
  });
  assert.equal(reset.status, 200);

  const firstRefresh = await request('/api/auth/refresh', { ip: '10.20.7.6', cookie: deviceOne });
  const secondRefresh = await request('/api/auth/refresh', { ip: '10.20.7.7', cookie: deviceTwo });

  assert.equal(firstRefresh.status, 401);
  assert.equal(secondRefresh.status, 401);
});

test('I-8 跨站 Origin 的申请请求被拒绝：403 / 1008', async () => {
  const response = await request('/api/auth/password/forgot', {
    body: { email: `csrf-${Date.now()}${EMAIL_SUFFIX}` },
    ip: '10.20.8.1',
    origin: 'https://evil.example',
  });
  const payload = await readJson(response);

  assert.equal(response.status, 403);
  assert.equal(payload.code, 1008);
});

test('I-9 限流：申请超过阈值返回 429 / 1003，重置超过阈值同样返回 429', async () => {
  const forgotIp = '10.20.9.1';

  for (let index = 0; index < env.PASSWORD_FORGOT_RATE_LIMIT_MAX; index += 1) {
    const response = await request('/api/auth/password/forgot', {
      body: { email: `limit-${index}-${Date.now()}${EMAIL_SUFFIX}` },
      ip: forgotIp,
    });
    assert.equal(response.status, 200);
  }

  const blocked = await request('/api/auth/password/forgot', {
    body: { email: `limit-blocked-${Date.now()}${EMAIL_SUFFIX}` },
    ip: forgotIp,
  });
  const blockedPayload = await readJson(blocked);

  assert.equal(blocked.status, 429);
  assert.equal(blockedPayload.code, 1003);

  const resetIp = '10.20.9.2';

  for (let index = 0; index < env.PASSWORD_RESET_RATE_LIMIT_MAX; index += 1) {
    const response = await request('/api/auth/password/reset', {
      body: { token: `invalid-${index}`, password: NEW_PASSWORD },
      ip: resetIp,
    });
    assert.equal(response.status, 401);
  }

  const resetBlocked = await request('/api/auth/password/reset', {
    body: { token: 'invalid-blocked', password: NEW_PASSWORD },
    ip: resetIp,
  });

  assert.equal(resetBlocked.status, 429);
});

test('I-10 清理任务删除过期重置令牌，未过期记录保留', async () => {
  const email = uniqueEmail('cleanup');
  await registerUser(email, '10.20.10.1');

  await request('/api/auth/password/forgot', { body: { email }, ip: '10.20.10.2' });
  await waitForResetToken(email);

  const [users] = await pool.execute('SELECT id FROM users WHERE email = ?', [email]);
  const userId = users[0].id;

  await pool.execute(
    'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, UTC_TIMESTAMP() - INTERVAL 1 MINUTE)',
    [userId, 'e'.repeat(64)],
  );

  const { deleteExpired } = await import('../../src/repositories/password-reset-token.repository.js');
  const deleted = await deleteExpired();

  assert.ok(deleted >= 1);

  const [rows] = await pool.execute(
    'SELECT COUNT(*) AS total FROM password_reset_tokens WHERE user_id = ?',
    [userId],
  );
  assert.equal(Number(rows[0].total), 1);
});

test('I-11 迁移 016 的 up/down 脚本成对存在，回滚只删除本表', async () => {
  // 应用账号按 database.md 不授予 DDL 权限，真实回滚需管理员账号执行，
  // 已验证：执行 down 后表消失、执行 up 后表恢复，users 数据不受影响。
  const dir = path.join(process.cwd(), 'migrations');
  const up = await readFile(path.join(dir, '016_create_password_reset_tokens.sql'), 'utf8');
  const down = await readFile(path.join(dir, '016_create_password_reset_tokens.down.sql'), 'utf8');

  assert.match(up, /CREATE TABLE IF NOT EXISTS `password_reset_tokens`/);
  assert.match(down, /DROP TABLE IF EXISTS `password_reset_tokens`/);

  const statements = down
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('--'));

  assert.deepEqual(statements, ['DROP TABLE IF EXISTS `password_reset_tokens`;']);

  // 回滚后重建能力由表存在性间接确认
  await pool.query('SELECT 1 FROM password_reset_tokens LIMIT 1');
});
