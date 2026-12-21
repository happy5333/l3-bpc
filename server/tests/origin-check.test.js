import test from 'node:test';
import assert from 'node:assert/strict';
import { createOriginCheck } from '../src/middlewares/origin-check.js';
import { AppError, ERROR_CODES } from '../src/utils/errors.js';

function createReq({ method = 'POST', origin, host = 'localhost:3000' } = {}) {
  const headers = { host };

  if (origin !== undefined) headers.origin = origin;

  return {
    method,
    headers,
    get(name) {
      return this.headers[name.toLowerCase()];
    },
  };
}

function run(req) {
  return new Promise((resolve) => {
    createOriginCheck({ allowedOrigins: ['http://localhost:5173'] })(req, {}, resolve);
  });
}

test('GET 请求不做 Origin 校验', async () => {
  const result = await run(createReq({ method: 'GET', origin: 'http://evil.example' }));

  assert.equal(result, undefined);
});

test('无 Origin 的非浏览器请求放行', async () => {
  const result = await run(createReq());

  assert.equal(result, undefined);
});

test('Origin 与 Host 同主机时放行', async () => {
  const result = await run(createReq({ origin: 'https://bpc.example.com', host: 'bpc.example.com' }));

  assert.equal(result, undefined);
});

test('命中白名单放行（开发环境 Vite 代理）', async () => {
  const result = await run(createReq({ origin: 'http://localhost:5173', host: 'localhost:3000' }));

  assert.equal(result, undefined);
});

test('跨站 Origin 返回 403 / 1008', async () => {
  for (const origin of ['http://evil.example', 'not-a-url']) {
    const error = await run(createReq({ origin }));

    assert.ok(error instanceof AppError);
    assert.equal(error.statusCode, 403);
    assert.equal(error.code, ERROR_CODES.FORBIDDEN);
  }
});
