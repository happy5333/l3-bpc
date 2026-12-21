import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';

// 必须在导入 app 之前设置：信任一跳代理后 X-Forwarded-For 才会被当作客户端 IP，
// 从而让每个用例使用独立 IP，互不消耗限流额度。
const originalTrustProxyHops = process.env.TRUST_PROXY_HOPS;

process.env.TRUST_PROXY_HOPS = '1';

const EMAIL_SUFFIX = '@example.test';
const PASSWORD = 'abc12345';
const COOKIE_NAME = 'bpc_refresh_token';

let server;
let baseUrl;
let pool;
let refreshRateLimitMax;
let apiRateLimitMax;

function request(pathname, { method = 'POST', body, ip = '10.0.0.1', cookie, origin } = {}) {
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

async function readJson(response) {
  return response.json();
}

function setCookies(response) {
  return response.headers.getSetCookie();
}

// 从 Set-Cookie 头提取可直接用于下次请求的 Cookie 键值对
function extractCookie(response) {
  return setCookies(response)[0].split(';')[0];
}

before(async () => {
  const { app } = await import('../../src/app.js');
  const db = await import('../../src/db/pool.js');
  const { env } = await import('../../src/config/env.js');

  refreshRateLimitMax = env.REFRESH_RATE_LIMIT_MAX;
  apiRateLimitMax = env.API_RATE_LIMIT_MAX;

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

  if (originalTrustProxyHops === undefined) {
    delete process.env.TRUST_PROXY_HOPS;
  } else {
    process.env.TRUST_PROXY_HOPS = originalTrustProxyHops;
  }
});

function uniqueEmail(label) {
  return `http-${label}-${Date.now()}${Math.floor(Math.random() * 1000)}${EMAIL_SUFFIX}`;
}

async function registerAndLogin(label, ip) {
  const email = uniqueEmail(label);

  await request('/api/auth/register', { body: { email, password: PASSWORD }, ip: `${ip}.1` });

  const login = await request('/api/auth/login', {
    body: { email, password: PASSWORD },
    ip: `${ip}.2`,
  });

  return { email, login, payload: await readJson(login), cookie: extractCookie(login) };
}

test('POST /api/auth/register：201，返回 access token，邮箱小写存储，不返回 refreshToken 与 Cookie', async () => {
  const email = uniqueEmail('register');
  const response = await request('/api/auth/register', {
    body: { email: `  ${email.toUpperCase()}  `, password: PASSWORD },
    ip: '10.0.1.1',
  });
  const payload = await readJson(response);

  assert.equal(response.status, 201);
  assert.equal(payload.code, 0);
  assert.equal(payload.data.email, email);
  assert.equal(payload.data.tokenType, 'Bearer');
  assert.equal(typeof payload.data.token, 'string');
  // L3-BPC-SPEC-001：注册只签发 access token，不下发 refresh token
  assert.equal(payload.data.refreshToken, undefined);
  assert.equal(setCookies(response).length, 0);
});

test('POST /api/auth/register：重复邮箱返回 409 / 1002', async () => {
  const email = uniqueEmail('duplicate');

  await request('/api/auth/register', {
    body: { email, password: PASSWORD },
    ip: '10.0.1.2',
  });

  const response = await request('/api/auth/register', {
    body: { email, password: PASSWORD },
    ip: '10.0.1.3',
  });
  const payload = await readJson(response);

  assert.equal(response.status, 409);
  assert.equal(payload.code, 1002);
  assert.equal(payload.data, null);
});

test('POST /api/auth/register：参数非法返回 400 / 1001', async () => {
  const response = await request('/api/auth/register', {
    body: { email: 'not-an-email', password: 'short' },
    ip: '10.0.1.4',
  });
  const payload = await readJson(response);

  assert.equal(response.status, 400);
  assert.equal(payload.code, 1001);
});

test('POST /api/auth/login：成功下发 httpOnly 会话 Cookie，密码错误与邮箱不存在同为 401 / 1005', async () => {
  const email = uniqueEmail('login');

  await request('/api/auth/register', {
    body: { email, password: PASSWORD },
    ip: '10.0.2.1',
  });

  const ok = await request('/api/auth/login', {
    body: { email, password: PASSWORD },
    ip: '10.0.2.2',
  });
  const okPayload = await readJson(ok);

  assert.equal(ok.status, 200);
  assert.equal(okPayload.code, 0);
  assert.equal(okPayload.data.refreshToken, undefined);
  assert.equal(ok.headers.get('cache-control'), 'no-store');

  const cookies = setCookies(ok);

  assert.equal(cookies.length, 1);
  assert.match(cookies[0], new RegExp(`^${COOKIE_NAME}=`));
  assert.match(cookies[0], /Path=\/api\/auth/);
  assert.match(cookies[0], /HttpOnly/);
  assert.match(cookies[0], /SameSite=Strict/);
  // 会话 Cookie：不设置 Max-Age / Expires
  assert.doesNotMatch(cookies[0], /Max-Age|Expires/);

  const wrongPassword = await request('/api/auth/login', {
    body: { email, password: 'wrong12345' },
    ip: '10.0.2.3',
  });
  const wrongPasswordPayload = await readJson(wrongPassword);

  assert.equal(wrongPassword.status, 401);
  assert.equal(wrongPasswordPayload.code, 1005);

  const unknownEmail = await request('/api/auth/login', {
    body: { email: uniqueEmail('nobody'), password: PASSWORD },
    ip: '10.0.2.4',
  });
  const unknownEmailPayload = await readJson(unknownEmail);

  assert.equal(unknownEmail.status, 401);
  assert.equal(unknownEmailPayload.code, 1005);
  assert.equal(unknownEmailPayload.message, wrongPasswordPayload.message);
});

test('POST /api/auth/login：跨站 Origin 返回 403 / 1008', async () => {
  const response = await request('/api/auth/login', {
    body: { email: uniqueEmail('origin'), password: PASSWORD },
    ip: '10.0.2.9',
    origin: 'http://evil.example',
  });
  const payload = await readJson(response);

  assert.equal(response.status, 403);
  assert.equal(payload.code, 1008);
  assert.equal(payload.data, null);
});

test('GET /api/auth/me：无 token 返回 401 / 1007，带 token 返回资料', async () => {
  const email = uniqueEmail('me');
  const register = await request('/api/auth/register', {
    body: { email, password: PASSWORD },
    ip: '10.0.3.1',
  });
  const { token } = (await readJson(register)).data;

  const anonymous = await request('/api/auth/me', { method: 'GET', ip: '10.0.3.2' });
  const anonymousPayload = await readJson(anonymous);

  assert.equal(anonymous.status, 401);
  assert.equal(anonymousPayload.code, 1007);

  const authorized = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}`, 'X-Forwarded-For': '10.0.3.3' },
  });
  const authorizedPayload = await readJson(authorized);

  assert.equal(authorized.status, 200);
  assert.equal(authorizedPayload.data.email, email);
});

test('POST /api/auth/refresh：凭 Cookie 轮换成功，响应体不含 refreshToken', async () => {
  const { login } = await registerAndLogin('refresh', '10.0.4');
  const oldCookie = extractCookie(login);

  const refreshed = await request('/api/auth/refresh', { ip: '10.0.4.3', cookie: oldCookie });
  const refreshedPayload = await readJson(refreshed);

  assert.equal(refreshed.status, 200);
  assert.equal(refreshedPayload.code, 0);
  assert.equal(typeof refreshedPayload.data.token, 'string');
  assert.equal(refreshedPayload.data.refreshToken, undefined);
  // T-38：含令牌的响应不得被中间层缓存
  assert.equal(refreshed.headers.get('cache-control'), 'no-store');

  const newCookie = extractCookie(refreshed);

  assert.notEqual(newCookie, oldCookie);

  // 重用已轮换的旧 Cookie：拒绝并吊销该用户全部 token
  const reused = await request('/api/auth/refresh', { ip: '10.0.4.4', cookie: oldCookie });
  const reusedPayload = await readJson(reused);

  assert.equal(reused.status, 401);
  assert.equal(reusedPayload.code, 1006);

  const reusedNew = await request('/api/auth/refresh', { ip: '10.0.4.5', cookie: newCookie });
  const reusedNewPayload = await readJson(reusedNew);

  assert.equal(reusedNew.status, 401);
  assert.equal(reusedNewPayload.code, 1006);
});

test('POST /api/auth/refresh：无 Cookie 返回 401 / 1006', async () => {
  const response = await request('/api/auth/refresh', { ip: '10.0.4.9' });
  const payload = await readJson(response);

  assert.equal(response.status, 401);
  assert.equal(payload.code, 1006);
});

test('POST /api/auth/logout：凭 Cookie 吊销并清除 Cookie，此后无法刷新', async () => {
  const { login, cookie } = await registerAndLogin('logout', '10.0.5');

  assert.equal(login.status, 200);

  const logout = await request('/api/auth/logout', { ip: '10.0.5.3', cookie });
  const logoutPayload = await readJson(logout);

  assert.equal(logout.status, 200);
  assert.equal(logoutPayload.code, 0);

  const cleared = setCookies(logout);

  assert.equal(cleared.length, 1);
  assert.match(cleared[0], new RegExp(`^${COOKIE_NAME}=;`));
  assert.match(cleared[0], /Max-Age=0/);

  // 登出即物理删除：库中不再保留该 token
  const tokenValue = cookie.split('=')[1];
  const [rows] = await pool.execute(
    'SELECT COUNT(*) AS count FROM refresh_tokens WHERE token_hash = SHA2(?, 256)',
    [tokenValue],
  );

  assert.equal(Number(rows[0].count), 0);

  const refreshed = await request('/api/auth/refresh', { ip: '10.0.5.4', cookie });
  const refreshedPayload = await readJson(refreshed);

  assert.equal(refreshed.status, 401);
  assert.equal(refreshedPayload.code, 1006);

  // 幂等：无 Cookie 登出同样 200，并清除 Cookie
  const missing = await request('/api/auth/logout', { ip: '10.0.5.5' });
  const missingPayload = await readJson(missing);

  assert.equal(missing.status, 200);
  assert.equal(missingPayload.code, 0);
  assert.match(setCookies(missing)[0], /Max-Age=0/);
});

test('POST /api/auth/login：同一 IP 超出登录限流返回 429 / 1003', async () => {
  const ip = '10.0.9.9';

  for (let attempt = 1; attempt <= 10; attempt += 1) {
    const response = await request('/api/auth/login', { body: {}, ip });

    assert.equal(response.status, 400, `第 ${attempt} 次请求应被参数校验拦截`);
  }

  const limited = await request('/api/auth/login', { body: {}, ip });
  const limitedPayload = await readJson(limited);

  assert.equal(limited.status, 429);
  assert.equal(limitedPayload.code, 1003);
});

test('POST /api/auth/register：同一邮箱并发注册仅一条成功', async () => {
  const email = uniqueEmail('race');
  const responses = await Promise.all([
    request('/api/auth/register', { body: { email, password: PASSWORD }, ip: '10.0.6.1' }),
    request('/api/auth/register', { body: { email, password: PASSWORD }, ip: '10.0.6.2' }),
  ]);
  const payloads = await Promise.all(responses.map(readJson));
  const statuses = responses.map((response) => response.status).sort((left, right) => left - right);

  assert.deepEqual(statuses, [201, 409]);

  const conflictIndex = responses.findIndex((response) => response.status === 409);

  assert.equal(payloads[conflictIndex].code, 1002);

  const [rows] = await pool.execute('SELECT COUNT(*) AS count FROM users WHERE email = ?', [email]);

  assert.equal(Number(rows[0].count), 1);
});

test('POST /api/auth/register：同一 IP 超出注册限流返回 429 / 1003', async () => {
  const ip = '10.0.8.8';

  for (let attempt = 1; attempt <= 10; attempt += 1) {
    const response = await request('/api/auth/register', {
      body: { email: uniqueEmail(`limit-${attempt}`), password: PASSWORD },
      ip,
    });

    assert.equal(response.status, 201, `第 ${attempt} 次注册应成功`);
  }

  const limited = await request('/api/auth/register', {
    body: { email: uniqueEmail('limit-11'), password: PASSWORD },
    ip,
  });
  const limitedPayload = await readJson(limited);

  assert.equal(limited.status, 429);
  assert.equal(limitedPayload.code, 1003);
});

test('POST /api/auth/refresh：同一 IP 超限流返回 429 / 1003，且不产生 Cookie 变更', async () => {
  const ip = '10.0.12.1';

  // 守卫：阈值不低于全局 /api 限流时会被全局限流先拦，用例循环内的 401 断言将失效
  assert.ok(
    refreshRateLimitMax < apiRateLimitMax,
    `REFRESH_RATE_LIMIT_MAX(${refreshRateLimitMax}) 需小于全局 API 限流(${apiRateLimitMax})`,
  );

  for (let attempt = 1; attempt <= refreshRateLimitMax; attempt += 1) {
    const response = await request('/api/auth/refresh', { ip });

    // 无 Cookie 刷新被业务拒绝，但请求已计入限流窗口
    assert.equal(response.status, 401, `第 ${attempt} 次无 Cookie 刷新应为 401`);
  }

  const limited = await request('/api/auth/refresh', { ip });
  const limitedPayload = await readJson(limited);

  assert.equal(limited.status, 429);
  assert.equal(limitedPayload.code, 1003);
  // 限流发生在业务之前：不得下发新 Cookie，也不得清空既有 Cookie
  assert.equal(setCookies(limited).length, 0);
});

test('POST /api/auth/logout：同一 IP 超限流返回 429 / 1003', async () => {
  const ip = '10.0.12.2';

  for (let attempt = 1; attempt <= refreshRateLimitMax; attempt += 1) {
    const response = await request('/api/auth/logout', { ip });

    assert.equal(response.status, 200, `第 ${attempt} 次无 Cookie 登出应为 200`);
  }

  const limited = await request('/api/auth/logout', { ip });
  const limitedPayload = await readJson(limited);

  assert.equal(limited.status, 429);
  assert.equal(limitedPayload.code, 1003);
});

test('未知路由返回 404 / 1009，与用户不存在（1004）区分', async () => {
  const response = await request('/api/not-exists', { method: 'GET', ip: '10.0.10.1' });
  const payload = await readJson(response);

  assert.equal(response.status, 404);
  assert.equal(payload.code, 1009);
  assert.equal(payload.message, '接口不存在');
});

test('POST /api/auth/refresh 与 /logout：跨站 Origin 返回 403 / 1008', async () => {
  const refresh = await request('/api/auth/refresh', { ip: '10.0.11.1', origin: 'http://evil.example' });
  const refreshPayload = await readJson(refresh);

  assert.equal(refresh.status, 403);
  assert.equal(refreshPayload.code, 1008);

  const logout = await request('/api/auth/logout', { ip: '10.0.11.2', origin: 'http://evil.example' });
  const logoutPayload = await readJson(logout);

  assert.equal(logout.status, 403);
  assert.equal(logoutPayload.code, 1008);
});

