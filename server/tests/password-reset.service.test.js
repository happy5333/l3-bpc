import test from 'node:test';
import assert from 'node:assert/strict';
import { createPasswordResetService } from '../src/services/password-reset.service.js';
import { AUDIT_MODULE, AUDIT_RESULT } from '../src/models/role-permission.constants.js';
import { DOMAIN_ERROR_STATUS, ERROR_CODES } from '../src/utils/errors.js';

const NOW = new Date('2026-12-20T10:00:00.000Z');
const EXPIRES_AT = new Date('2026-12-20T10:30:00.000Z');

function createHarness({ user = null, foundRecord = null, consumeResult = 1, mailFails = false } = {}) {
  const calls = {
    invalidate: [],
    create: [],
    consume: [],
    deleteAll: [],
    resetPassword: [],
    audit: [],
    independentAudit: [],
    mail: [],
    errors: [],
  };

  const userRepository = {
    findAuthAccountByEmail: async () => user,
    findAuthAccountById: async (id) => ({
      id,
      tenantId: 3,
      email: 'user@example.com',
      status: 'enabled',
    }),
    resetPassword: async (args) => {
      calls.resetPassword.push(args);
      return 1;
    },
  };

  const refreshTokenRepository = {
    deleteAllByUserId: async (userId) => {
      calls.deleteAll.push(userId);
      return 2;
    },
  };

  const passwordResetTokenRepository = {
    invalidateByUserId: async (userId) => {
      calls.invalidate.push(userId);
      return 1;
    },
    create: async (args) => {
      calls.create.push(args);
      return { id: 1, userId: args.userId, expiresAt: EXPIRES_AT, usedAt: null, createdAt: NOW };
    },
    findByHash: async () => foundRecord,
    consume: async (tokenHash) => {
      calls.consume.push(tokenHash);
      return consumeResult;
    },
  };

  const auditService = {
    append: async (_connection, event) => {
      calls.audit.push(event);
    },
    appendIndependent: async (event) => {
      calls.independentAudit.push(event);
    },
  };

  const mailer = {
    sendPasswordReset: async (message) => {
      calls.mail.push(message);
      if (mailFails) throw new Error('smtp down');
      return { delivered: true, channel: 'mock' };
    },
  };

  const service = createPasswordResetService({
    userRepository,
    refreshTokenRepository,
    passwordResetTokenRepository,
    withTransaction: async (callback) => callback({ connection: true }),
    hashPassword: async (password) => `hashed:${password}`,
    generatePasswordResetToken: () => 'plain-token',
    hashPasswordResetToken: (token) => `hash:${token}`,
    mailer,
    auditService,
    logger: { error: (context, message) => calls.errors.push({ context, message }) },
    frontendBaseUrl: 'https://app.example.com',
    tokenTtlMinutes: 30,
  });

  return { service, calls };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

const enabledUser = {
  id: 7,
  tenantId: 3,
  email: 'user@example.com',
  status: 'enabled',
  passwordHash: 'hash',
};

test('T-2：邮箱存在且启用时作废旧令牌、写入新令牌并投递邮件', async () => {
  const { service, calls } = createHarness({ user: enabledUser });

  const result = await service.requestReset({ email: 'user@example.com' }, { ip: '10.0.0.1' });
  await flush();

  assert.deepEqual(result, { accepted: true });
  assert.deepEqual(calls.invalidate, [7]);
  assert.equal(calls.create.length, 1);
  assert.equal(calls.create[0].tokenHash, 'hash:plain-token');
  assert.equal(calls.create[0].ttlMinutes, 30);
  assert.equal(calls.create[0].requestedIp, '10.0.0.1');

  assert.equal(calls.mail.length, 1);
  assert.equal(calls.mail[0].to, 'user@example.com');
  assert.equal(calls.mail[0].resetUrl, 'https://app.example.com/reset-password?token=plain-token');

  assert.equal(calls.independentAudit.length, 1);
  assert.equal(calls.independentAudit[0].module, AUDIT_MODULE.PASSWORD);
  assert.equal(calls.independentAudit[0].action, 'auth.password.request');
  assert.equal(calls.independentAudit[0].result, AUDIT_RESULT.SUCCESS);
  assert.deepEqual(calls.independentAudit[0].after, { expiresAt: EXPIRES_AT.toISOString() });
});

test('T-3：邮箱不存在时不写库、不发信、不写审计，返回值与命中分支一致', async () => {
  const hit = createHarness({ user: enabledUser });
  const miss = createHarness({ user: null });

  const hitResult = await hit.service.requestReset({ email: 'user@example.com' }, {});
  const missResult = await miss.service.requestReset({ email: 'nobody@example.com' }, {});
  await flush();

  assert.deepEqual(missResult, hitResult);
  assert.equal(miss.calls.create.length, 0);
  assert.deepEqual(miss.calls.invalidate, []);
  assert.equal(miss.calls.mail.length, 0);
  assert.equal(miss.calls.independentAudit.length, 0);
});

test('T-4：禁用账号不发信也不写新令牌，返回统一成功并写 failure 审计', async () => {
  const { service, calls } = createHarness({ user: { ...enabledUser, status: 'disabled' } });

  const result = await service.requestReset({ email: 'user@example.com' }, {});
  await flush();

  assert.deepEqual(result, { accepted: true });
  assert.equal(calls.create.length, 0);
  assert.equal(calls.mail.length, 0);
  assert.equal(calls.independentAudit.length, 1);
  assert.equal(calls.independentAudit[0].result, AUDIT_RESULT.FAILURE);
  assert.deepEqual(calls.independentAudit[0].after, { reason: 'account-disabled' });
});

test('T-5：邮件投递失败仍返回成功，只记录 error 日志且不泄露令牌与链接', async () => {
  const { service, calls } = createHarness({ user: enabledUser, mailFails: true });

  const result = await service.requestReset({ email: 'user@example.com' }, {});
  await flush();

  assert.deepEqual(result, { accepted: true });
  assert.equal(calls.errors.length, 1);

  const logged = JSON.stringify(calls.errors[0]);
  assert.equal(logged.includes('plain-token'), false);
  assert.equal(logged.includes('reset-password?token'), false);
  assert.equal(logged.includes('user@example.com'), false);
});

test('T-7：verifyToken 对未使用未过期令牌返回 valid 与 expiresAt', async () => {
  const { service } = createHarness({
    foundRecord: { id: 1, userId: 7, expiresAt: EXPIRES_AT, usedAt: null, isExpired: false },
  });

  const result = await service.verifyToken({ token: 'plain-token' });

  assert.deepEqual(result, { valid: true, expiresAt: EXPIRES_AT.toISOString() });
});

test('T-7：verifyToken 对已使用、已过期、不存在一律返回 valid:false', async () => {
  const used = createHarness({
    foundRecord: { id: 1, userId: 7, expiresAt: EXPIRES_AT, usedAt: NOW, isExpired: false },
  });
  const expired = createHarness({
    foundRecord: { id: 1, userId: 7, expiresAt: EXPIRES_AT, usedAt: null, isExpired: true },
  });
  const missing = createHarness({ foundRecord: null });

  assert.deepEqual(await used.service.verifyToken({ token: 't' }), { valid: false });
  assert.deepEqual(await expired.service.verifyToken({ token: 't' }), { valid: false });
  assert.deepEqual(await missing.service.verifyToken({ token: 't' }), { valid: false });
});

test('T-8：resetPassword 成功时消费令牌、清会话、改密码并写成功审计', async () => {
  const { service, calls } = createHarness({
    foundRecord: { id: 1, userId: 7, expiresAt: EXPIRES_AT, usedAt: null, isExpired: false },
  });

  const result = await service.resetPassword(
    { token: 'plain-token', password: 'newpass123' },
    { tenantId: 3, ip: '10.0.0.1' },
  );

  assert.equal(result.reset, true);
  assert.deepEqual(calls.consume, ['hash:plain-token']);
  assert.deepEqual(calls.deleteAll, [7]);
  assert.deepEqual(calls.resetPassword, [{ id: 7, passwordHash: 'hashed:newpass123' }]);
  assert.equal(calls.audit.length, 1);
  assert.equal(calls.audit[0].action, 'auth.password.reset');
  assert.equal(calls.audit[0].result, AUDIT_RESULT.SUCCESS);
  assert.equal(calls.audit[0].tenantId, 3);
  assert.equal(calls.audit[0].actorEmailSnapshot, 'user@example.com');
  assert.deepEqual(calls.audit[0].after, { passwordChanged: true });
  assert.equal(calls.independentAudit.length, 0);
});

test('T-9：令牌已被消费时抛出 1020，且不改密码、不清会话，并写 failure 审计', async () => {
  const { service, calls } = createHarness({
    foundRecord: { id: 1, userId: 7, expiresAt: EXPIRES_AT, usedAt: null, isExpired: false },
    consumeResult: 0,
  });

  await assert.rejects(
    () => service.resetPassword({ token: 'plain-token', password: 'newpass123' }, {}),
    (error) => {
      assert.equal(error.code, ERROR_CODES.RESET_TOKEN_INVALID);
      return true;
    },
  );

  assert.deepEqual(calls.resetPassword, []);
  assert.deepEqual(calls.deleteAll, []);
  assert.equal(calls.audit.length, 0);
  assert.equal(calls.independentAudit.length, 1);
  assert.equal(calls.independentAudit[0].result, AUDIT_RESULT.FAILURE);
  assert.deepEqual(calls.independentAudit[0].after, { reason: 'invalid-token' });
});

test('T-9：令牌不存在时抛出 1020，不进入消费与改密', async () => {
  const { service, calls } = createHarness({ foundRecord: null });

  await assert.rejects(
    () => service.resetPassword({ token: 'unknown', password: 'newpass123' }, {}),
    (error) => error.code === ERROR_CODES.RESET_TOKEN_INVALID,
  );

  assert.deepEqual(calls.consume, []);
  assert.deepEqual(calls.resetPassword, []);
});

test('T-12：错误码 1020 映射为 401', () => {
  assert.equal(ERROR_CODES.RESET_TOKEN_INVALID, 1020);
  assert.equal(DOMAIN_ERROR_STATUS[ERROR_CODES.RESET_TOKEN_INVALID], 401);
});
