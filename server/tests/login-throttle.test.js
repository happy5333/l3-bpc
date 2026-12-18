import test from 'node:test';
import assert from 'node:assert/strict';
import { createLoginThrottle } from '../src/middlewares/login-throttle.js';
import { ERROR_CODES } from '../src/utils/errors.js';

function createRes() {
  const listeners = {};

  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    on(event, handler) {
      listeners[event] = handler;
      return this;
    },
    finish(statusCode) {
      this.statusCode = statusCode;
      listeners.finish?.();
    },
  };
}

function attempt(throttle, email, statusCode = 401) {
  const req = { body: { email } };
  const res = createRes();
  let nextCalled = false;

  throttle(req, res, () => {
    nextCalled = true;
  });

  // 已被节流拦截时不会再触发 finish，也不应覆盖已经写出的 429
  if (nextCalled) res.finish(statusCode);

  return { nextCalled, res };
}

function createThrottle(options = {}) {
  let clock = 1_000_000;

  return {
    throttle: createLoginThrottle({
      maxFailures: 3,
      windowMs: 1000,
      now: () => clock,
      ...options,
    }),
    advance(ms) {
      clock += ms;
    },
  };
}

test('同一账号连续失败达到阈值后直接返回 429/1003，且不再进入登录逻辑', () => {
  const { throttle } = createThrottle();

  for (let i = 0; i < 3; i += 1) {
    assert.equal(attempt(throttle, 'user@example.com').nextCalled, true);
  }

  const blocked = attempt(throttle, 'user@example.com');

  assert.equal(blocked.nextCalled, false);
  assert.equal(blocked.res.statusCode, 429);
  assert.equal(blocked.res.body.code, ERROR_CODES.TOO_MANY_REQUESTS);
  assert.equal(blocked.res.body.data, null);
});

test('邮箱大小写与前后空格共享同一计数桶', () => {
  const { throttle } = createThrottle();

  attempt(throttle, ' User@Example.com ');
  attempt(throttle, 'USER@EXAMPLE.COM');
  attempt(throttle, 'user@example.com ');

  assert.equal(attempt(throttle, 'user@example.com').nextCalled, false);
});

test('登录成功后计数清零，正常用户不会被历史失败拖累', () => {
  const { throttle } = createThrottle();

  attempt(throttle, 'user@example.com');
  attempt(throttle, 'user@example.com');

  assert.equal(attempt(throttle, 'user@example.com', 200).nextCalled, true);

  // 清零后重新计数：再失败两次仍在阈值内
  assert.equal(attempt(throttle, 'user@example.com').nextCalled, true);
  assert.equal(attempt(throttle, 'user@example.com').nextCalled, true);
  assert.equal(attempt(throttle, 'user@example.com').nextCalled, true);
  assert.equal(attempt(throttle, 'user@example.com').nextCalled, false);
});

test('不同邮箱互不影响，一个账号被锁不波及其他账号', () => {
  const { throttle } = createThrottle();

  for (let i = 0; i < 3; i += 1) {
    attempt(throttle, 'locked@example.com');
  }

  assert.equal(attempt(throttle, 'locked@example.com').nextCalled, false);
  assert.equal(attempt(throttle, 'other@example.com').nextCalled, true);
});

test('时间窗过后自动解锁，避免账号被永久锁死', () => {
  const { throttle, advance } = createThrottle();

  for (let i = 0; i < 3; i += 1) {
    attempt(throttle, 'user@example.com');
  }

  assert.equal(attempt(throttle, 'user@example.com').nextCalled, false);

  advance(1001);

  assert.equal(attempt(throttle, 'user@example.com').nextCalled, true);
});

test('只有 401 计入失败：400 等其它响应不累计', () => {
  const { throttle } = createThrottle();

  attempt(throttle, 'user@example.com', 400);
  attempt(throttle, 'user@example.com', 400);
  attempt(throttle, 'user@example.com', 400);

  assert.equal(attempt(throttle, 'user@example.com').nextCalled, true);
});

test('缺少 email 时直接放行，交由后续校验处理', () => {
  const { throttle } = createThrottle();
  const req = { body: {} };
  const res = createRes();
  let nextCalled = false;

  throttle(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
});
