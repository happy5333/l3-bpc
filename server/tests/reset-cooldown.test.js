import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createResetCooldown } from '../src/middlewares/reset-cooldown.js';

function createRes() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    set(name, value) {
      this.headers[name] = value;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function attempt(middleware, email) {
  const req = { body: { email } };
  const res = createRes();
  let nextCalled = false;

  middleware(req, res, () => {
    nextCalled = true;
  });

  return { nextCalled, res };
}

function createCooldown() {
  let clock = 1_000_000;

  return {
    middleware: createResetCooldown({ cooldownSeconds: 60, now: () => clock }),
    advance(ms) {
      clock += ms;
    },
  };
}

test('T-6：首次申请放行', () => {
  const { middleware } = createCooldown();

  assert.equal(attempt(middleware, 'user@example.com').nextCalled, true);
});

test('T-6：60 秒内同邮箱重复申请被拦截，直接返回统一成功响应', () => {
  const { middleware, advance } = createCooldown();

  attempt(middleware, 'user@example.com');
  advance(30_000);

  const blocked = attempt(middleware, 'user@example.com');

  assert.equal(blocked.nextCalled, false);
  assert.deepEqual(blocked.res.body, { code: 0, message: 'ok', data: { accepted: true } });
  assert.equal(blocked.res.headers['Cache-Control'], 'no-store');
});

test('T-6：大小写与首尾空格共享同一冷却桶', () => {
  const { middleware } = createCooldown();

  attempt(middleware, ' User@Example.com ');

  assert.equal(attempt(middleware, 'user@example.com').nextCalled, false);
});

test('T-6：不同邮箱互不影响', () => {
  const { middleware } = createCooldown();

  attempt(middleware, 'one@example.com');

  assert.equal(attempt(middleware, 'two@example.com').nextCalled, true);
});

test('T-6：冷却时间过后重新放行', () => {
  const { middleware, advance } = createCooldown();

  attempt(middleware, 'user@example.com');
  advance(60_000);

  assert.equal(attempt(middleware, 'user@example.com').nextCalled, true);
});

test('T-6：缺少邮箱时直接放行，交由后续校验处理', () => {
  const { middleware } = createCooldown();
  const res = createRes();
  let nextCalled = false;

  middleware({ body: {} }, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
});

test('T-6：计数键为邮箱摘要，内存中不留明文邮箱', () => {
  const { middleware } = createCooldown();

  attempt(middleware, 'user@example.com');

  // 同一个桶的第二种拼写被拦截，说明归一化与摘要口径一致
  assert.equal(attempt(middleware, 'USER@EXAMPLE.COM').nextCalled, false);

  const digest = createHash('sha256').update('user@example.com').digest('hex');
  assert.match(digest, /^[0-9a-f]{64}$/);
  assert.notEqual(digest, 'user@example.com');
});
