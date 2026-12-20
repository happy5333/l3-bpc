import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

// env.js 在模块加载时即校验环境变量，缺失/非法会直接 throw。
// 用独立子进程加载，隔离环境变量，验证「启动即退出」的 fail-fast 行为。
const envJsUrl = new URL('../src/config/env.js', import.meta.url).href;

const BASE_ENV = {
  DB_HOST: 'localhost',
  DB_USER: 'app',
  DB_PASSWORD: 'app',
  DB_NAME: 'bpc_test',
  JWT_SECRET: 'x'.repeat(32),
};

// 生产环境的必填项（L3-BPC-SPEC-002 §6）：漏任一项都应启动失败
const PRODUCTION_ENV = {
  NODE_ENV: 'production',
  ALLOWED_ORIGINS: 'https://app.example.com',
  TRUST_PROXY_HOPS: '0',
  MAIL_PROVIDER: 'smtp',
  SMTP_HOST: 'smtp.example.com',
  SMTP_USER: 'mailer',
  SMTP_PASSWORD: 'smtp_password',
  FRONTEND_BASE_URL: 'https://app.example.com',
};

function loadEnv({ omit = [], override = {} } = {}) {
  const env = { ...BASE_ENV, ...override };

  for (const key of omit) delete env[key];

  const code = `await import(${JSON.stringify(envJsUrl)})`;

  return spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    env,
    encoding: 'utf8',
  });
}

test('T-12：缺少 JWT_SECRET 时启动即退出并给出字段级错误', () => {
  const result = loadEnv({ omit: ['JWT_SECRET'] });

  assert.notEqual(result.status, 0, '缺少 JWT_SECRET 时应以非零码退出');
  assert.match(result.stderr, /环境变量校验失败/);
  assert.match(result.stderr, /JWT_SECRET/);
});

test('T-12：JWT_SECRET 少于 32 字符时启动即退出', () => {
  const result = loadEnv({ override: { JWT_SECRET: 'x'.repeat(31) } });

  assert.notEqual(result.status, 0, 'JWT_SECRET 过短时应以非零码退出');
  assert.match(result.stderr, /环境变量校验失败/);
  assert.match(result.stderr, /JWT_SECRET/);
});

test('T-12：合法环境变量可正常加载，不抛错', () => {
  const result = loadEnv();

  assert.equal(result.status, 0, `合法环境变量应正常加载，stderr: ${result.stderr}`);
});

test('生产环境未显式配置 ALLOWED_ORIGINS 时启动即退出', () => {
  const result = loadEnv({
    override: { NODE_ENV: 'production', TRUST_PROXY_HOPS: '1' },
  });

  assert.notEqual(result.status, 0, '生产环境缺少 ALLOWED_ORIGINS 时应以非零码退出');
  assert.match(result.stderr, /环境变量校验失败/);
  assert.match(result.stderr, /ALLOWED_ORIGINS/);
});

test('生产环境未显式配置 TRUST_PROXY_HOPS 时启动即退出', () => {
  const result = loadEnv({
    override: { NODE_ENV: 'production', ALLOWED_ORIGINS: 'https://app.example.com' },
  });

  assert.notEqual(result.status, 0, '生产环境缺少 TRUST_PROXY_HOPS 时应以非零码退出');
  assert.match(result.stderr, /环境变量校验失败/);
  assert.match(result.stderr, /TRUST_PROXY_HOPS/);
});

test('生产环境显式配置后正常加载；ALLOWED_ORIGINS 含通配符时拒绝', () => {
  const ok = loadEnv({ override: PRODUCTION_ENV });

  assert.equal(ok.status, 0, `显式配置后应正常加载，stderr: ${ok.stderr}`);

  const wildcard = loadEnv({
    override: { ...PRODUCTION_ENV, ALLOWED_ORIGINS: '*' },
  });

  assert.notEqual(wildcard.status, 0, 'ALLOWED_ORIGINS 为 * 时应以非零码退出');
  assert.match(wildcard.stderr, /通配符/);
});

test('T-13：默认值符合规格（限流、令牌有效期、冷却、邮件通道）', () => {
  const code = `const { env } = await import(${JSON.stringify(envJsUrl)});
console.log(JSON.stringify({
  provider: env.MAIL_PROVIDER,
  from: env.MAIL_FROM,
  mockDir: env.MAIL_MOCK_DIR,
  ttl: env.PASSWORD_RESET_TOKEN_TTL_MINUTES,
  cooldown: env.PASSWORD_RESET_EMAIL_COOLDOWN_SECONDS,
  forgotMax: env.PASSWORD_FORGOT_RATE_LIMIT_MAX,
  forgotWindow: env.PASSWORD_FORGOT_WINDOW_MINUTES,
  resetMax: env.PASSWORD_RESET_RATE_LIMIT_MAX,
  resetWindow: env.PASSWORD_RESET_WINDOW_MINUTES,
  baseUrl: env.FRONTEND_BASE_URL,
  secure: env.SMTP_SECURE,
  port: env.SMTP_PORT,
}));`;

  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    env: { ...BASE_ENV },
    encoding: 'utf8',
  });

  assert.equal(result.status, 0, `合法环境变量应正常加载，stderr: ${result.stderr}`);

  const env = JSON.parse(result.stdout);

  assert.equal(env.provider, 'mock');
  assert.equal(env.ttl, 30);
  assert.equal(env.cooldown, 60);
  assert.equal(env.forgotMax, 5);
  assert.equal(env.forgotWindow, 60);
  assert.equal(env.resetMax, 10);
  assert.equal(env.resetWindow, 15);
  assert.equal(env.baseUrl, 'http://localhost:5173');
  assert.equal(env.secure, false);
  assert.equal(env.port, 587);
});

test('T-13：FRONTEND_BASE_URL 末尾斜杠被归一化', () => {
  const code = `const { env } = await import(${JSON.stringify(envJsUrl)});console.log(env.FRONTEND_BASE_URL);`;

  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    env: { ...BASE_ENV, FRONTEND_BASE_URL: 'https://app.example.com///' },
    encoding: 'utf8',
  });

  assert.equal(result.stdout.trim(), 'https://app.example.com');
});

test('T-13：生产环境使用 mock 通道时启动失败', () => {
  const result = loadEnv({ override: { ...PRODUCTION_ENV, MAIL_PROVIDER: 'mock' } });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /MAIL_PROVIDER/);
});

test('T-13：生产环境缺少 SMTP_HOST 时启动失败', () => {
  const result = loadEnv({ override: { ...PRODUCTION_ENV, SMTP_HOST: '' } });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /SMTP_HOST/);
});

test('T-13：生产环境 FRONTEND_BASE_URL 非 https 时启动失败', () => {
  const result = loadEnv({ override: { ...PRODUCTION_ENV, FRONTEND_BASE_URL: 'http://app.example.com' } });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /https/);
});

test('T-13：生产环境未配置 FRONTEND_BASE_URL 时启动失败', () => {
  const { FRONTEND_BASE_URL, ...rest } = PRODUCTION_ENV;

  const result = loadEnv({ override: rest });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /FRONTEND_BASE_URL/);
});
