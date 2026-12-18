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
  const ok = loadEnv({
    override: {
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://app.example.com',
      TRUST_PROXY_HOPS: '0',
    },
  });

  assert.equal(ok.status, 0, `显式配置后应正常加载，stderr: ${ok.stderr}`);

  const wildcard = loadEnv({
    override: {
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: '*',
      TRUST_PROXY_HOPS: '0',
    },
  });

  assert.notEqual(wildcard.status, 0, 'ALLOWED_ORIGINS 为 * 时应以非零码退出');
  assert.match(wildcard.stderr, /通配符/);
});
