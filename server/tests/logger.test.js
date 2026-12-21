import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

// logger.js 依赖 config/env.js，需要在合法环境下加载。
// 用子进程触发真实日志输出，捕获 stdout 后断言敏感字段均被替换为 [REDACTED]。
const loggerJsUrl = new URL('../src/utils/logger.js', import.meta.url).href;

const BASE_ENV = {
  NODE_ENV: 'development',
  DB_HOST: 'localhost',
  DB_USER: 'app',
  DB_PASSWORD: 'app',
  DB_NAME: 'bpc_test',
  JWT_SECRET: 'x'.repeat(32),
};

// 覆盖 logger.js 中已声明的脱敏路径：顶层敏感键、err 自有属性、err.config.headers。
const PLAINTEXT = [
  'SuperSecretPwd123',
  'jwt.header.payload.signature',
  'refresh-token-plain',
  'Bearer abc.def.ghi',
  'cookie-secret-value',
];

function runLogger() {
  const code = [
    `import { logger } from ${JSON.stringify(loggerJsUrl)};`,
    `logger.info({ password: '${PLAINTEXT[0]}', token: '${PLAINTEXT[1]}', refreshToken: '${PLAINTEXT[2]}', authorization: '${PLAINTEXT[3]}' }, 'sensitive top-level fields');`,
    `const err = new Error('boom');`,
    `err.password = '${PLAINTEXT[0]}';`,
    `err.token = '${PLAINTEXT[1]}';`,
    `err.config = { headers: { authorization: '${PLAINTEXT[3]}', cookie: '${PLAINTEXT[4]}' } };`,
    `logger.error({ err }, 'sensitive fields on error object');`,
  ].join('\n');

  return spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    env: BASE_ENV,
    encoding: 'utf8',
  });
}

test('T-8：日志输出中敏感字段被替换为 [REDACTED]，无明文泄露', () => {
  const result = runLogger();

  assert.equal(result.status, 0, `日志子进程应正常退出，stderr: ${result.stderr}`);
  assert.match(result.stdout, /\[REDACTED\]/);

  for (const secret of PLAINTEXT) {
    assert.equal(
      result.stdout.includes(secret),
      false,
      `日志泄露敏感字段: ${secret}`,
    );
  }
});
