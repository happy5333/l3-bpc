import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthService } from '../src/services/auth.service.js';
import { DomainError, ERROR_CODES } from '../src/utils/errors.js';
import { hashRefreshToken } from '../src/utils/token.js';

const user = {
  id: 1,
  email: 'user@example.com',
  passwordHash: 'hash-of-abc12345',
  createdAt: new Date('2026-12-13T00:00:00.000Z'),
};

function createUserRepository({ status = 'enabled' } = {}) {
  const touches = [];

  return {
    touches,
    async findAuthAccountByEmail(email) {
      return email === user.email
        ? { ...user, tenantId: 1, status }
        : null;
    },
    async findAccountById(id) {
      return id === user.id
        ? {
            id: user.id,
            tenantId: 1,
            email: user.email,
            displayName: '测试用户',
            status,
            createdAt: user.createdAt,
            lastLoginAt: null,
            organizationId: null,
          }
        : null;
    },
    async findByEmail(email) {
      return email === user.email ? { ...user } : null;
    },
    async findById(id) {
      return id === user.id ? { id: user.id, email: user.email, createdAt: user.createdAt } : null;
    },
    async lockById(id) {
      return id === user.id ? { id: user.id } : null;
    },
    async touchLastLoginAt(id) {
      touches.push(id);
    },
  };
}

function createRefreshTokenRepository() {
  const records = [];
  let nextId = 1;

  return {
    records,
    async create({ userId, tokenHash, ttlDays }) {
      const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
      records.push({ id: nextId++, userId, tokenHash, expiresAt, revokedAt: null });
    },
    async findByHash(tokenHash) {
      const record = records.find((item) => item.tokenHash === tokenHash);

      if (!record) return null;

      return {
        ...record,
        isExpired: new Date(record.expiresAt).getTime() <= Date.now(),
      };
    },
    async findByHashForUpdate(tokenHash) {
      return this.findByHash(tokenHash);
    },
    async consume(tokenHash) {
      const record = records.find(
        (item) =>
          item.tokenHash === tokenHash &&
          item.revokedAt === null &&
          new Date(item.expiresAt).getTime() > Date.now(),
      );

      if (!record) return 0;

      record.revokedAt = new Date();
      return 1;
    },
    async revokeById(id) {
      const record = records.find((item) => item.id === id && item.revokedAt === null);

      if (record) record.revokedAt = new Date();
    },
    async deleteByHash(tokenHash) {
      const index = records.findIndex((item) => item.tokenHash === tokenHash);

      if (index === -1) return 0;

      records.splice(index, 1);
      return 1;
    },
    async revokeAllByUserId(userId) {
      for (const record of records) {
        if (record.userId === userId && record.revokedAt === null) {
          record.revokedAt = new Date();
        }
      }
    },
  };
}

function createAuditService() {
  const events = [];

  return {
    events,
    async appendIndependent(event) {
      events.push(event);
    },
  };
}

function createService(overrides = {}) {
  const refreshTokenRepository = overrides.refreshTokenRepository ?? createRefreshTokenRepository();
  const auditService = overrides.auditService ?? createAuditService();
  let refreshCounter = 0;

  const service = createAuthService({
    userRepository: overrides.userRepository ?? createUserRepository(),
    refreshTokenRepository,
    withTransaction: async (callback) => callback(undefined),
    hashPassword: async () => 'hashed',
    verifyPassword: async (plain, hash) => hash === `hash-of-${plain}`,
    signAccessToken: (currentUser) => `access-${currentUser.id}`,
    generateRefreshToken: () => {
      refreshCounter += 1;
      return `refresh-token-${String(refreshCounter).padStart(16, '0')}`;
    },
    hashRefreshToken,
    expiresIn: 900,
    refreshTokenTtlDays: overrides.refreshTokenTtlDays ?? 7,
    auditService,
    ...overrides.service,
  });

  return { service, refreshTokenRepository, auditService };
}

test('登录成功：返回 access token 与 refresh token，refresh token 以哈希入库', async () => {
  const { service, refreshTokenRepository } = createService();

  const result = await service.login({ email: 'User@Example.com ', password: 'abc12345' });

  assert.equal(result.id, 1);
  assert.equal(result.email, 'user@example.com');
  assert.equal(result.token, 'access-1');
  assert.equal(result.tokenType, 'Bearer');
  assert.equal(result.expiresIn, 900);
  assert.equal(result.refreshTokenExpiresIn, 7 * 24 * 60 * 60);
  assert.equal(refreshTokenRepository.records.length, 1);
  const storedHash = refreshTokenRepository.records[0].tokenHash;

  assert.equal(storedHash, hashRefreshToken(result.refreshToken));
  assert.notEqual(storedHash, result.refreshToken);
  assert.match(storedHash, /^[0-9a-f]{64}$/);
  assert.notEqual(result.refreshToken, undefined);
});

test('密码错误与邮箱不存在返回相同的 401 业务错误', async () => {
  const { service } = createService();

  for (const payload of [
    { email: 'user@example.com', password: 'wrong12345' },
    { email: 'nobody@example.com', password: 'abc12345' },
  ]) {
    await assert.rejects(
      () => service.login(payload),
      (error) => {
        assert.ok(error instanceof DomainError);
        assert.equal(error.code, ERROR_CODES.INVALID_CREDENTIALS);
        assert.equal(error.message, '邮箱或密码错误');
        return true;
      },
    );
  }
});

test('刷新成功：旧 refresh token 被吊销并签发新 token', async () => {
  const { service, refreshTokenRepository } = createService();
  const login = await service.login({ email: 'user@example.com', password: 'abc12345' });

  const refreshed = await service.refresh({ refreshToken: login.refreshToken });

  assert.notEqual(refreshed.refreshToken, login.refreshToken);
  assert.equal(refreshed.token, 'access-1');
  assert.equal(refreshTokenRepository.records.length, 2);
  assert.ok(refreshTokenRepository.records[0].revokedAt instanceof Date);
  assert.equal(refreshTokenRepository.records[1].revokedAt, null);
});

test('重复使用已吊销的 refresh token：拒绝并吊销该用户全部 token', async () => {
  const { service, refreshTokenRepository } = createService();
  const login = await service.login({ email: 'user@example.com', password: 'abc12345' });
  await service.refresh({ refreshToken: login.refreshToken });

  await assert.rejects(
    () => service.refresh({ refreshToken: login.refreshToken }),
    (error) => {
      assert.ok(error instanceof DomainError);
      assert.equal(error.code, ERROR_CODES.INVALID_REFRESH_TOKEN);
      return true;
    },
  );

  assert.ok(refreshTokenRepository.records.every((record) => record.revokedAt instanceof Date));
});

test('refresh token 过期或不存在时返回 401', async () => {
  const { service, refreshTokenRepository } = createService();
  const login = await service.login({ email: 'user@example.com', password: 'abc12345' });
  refreshTokenRepository.records[0].expiresAt = new Date(Date.now() - 1000);

  for (const refreshToken of [login.refreshToken, 'not-exists-token-000000']) {
    await assert.rejects(
      () => service.refresh({ refreshToken }),
      (error) => {
        assert.equal(error.code, ERROR_CODES.INVALID_REFRESH_TOKEN);
        return true;
      },
    );
  }
});

test('登录成功：记录最近登录时间并写入成功审计', async () => {
  const userRepository = createUserRepository();
  const { service, auditService } = createService({ userRepository });

  await service.login(
    { email: 'user@example.com', password: 'abc12345' },
    { ip: '10.0.0.1', userAgent: 'test-agent', traceId: 'trace-1' },
  );

  assert.deepEqual(userRepository.touches, [1]);
  assert.equal(auditService.events.length, 1);
  assert.equal(auditService.events[0].result, 'success');
  assert.equal(auditService.events[0].module, 'auth.login');
  assert.equal(auditService.events[0].tenantId, 1);
  assert.equal(auditService.events[0].actorEmailSnapshot, 'user@example.com');
  assert.equal(auditService.events[0].ip, '10.0.0.1');
});

test('账号被禁用：密码正确也拒绝登录并写入失败审计', async () => {
  const userRepository = createUserRepository({ status: 'disabled' });
  const { service, auditService } = createService({ userRepository });

  await assert.rejects(
    () => service.login({ email: 'user@example.com', password: 'abc12345' }),
    (error) => {
      assert.ok(error instanceof DomainError);
      assert.equal(error.code, ERROR_CODES.ACCOUNT_DISABLED);
      return true;
    },
  );

  assert.deepEqual(userRepository.touches, []);
  assert.equal(auditService.events.length, 1);
  assert.equal(auditService.events[0].result, 'failure');
  assert.equal(auditService.events[0].after.reason, 'account-disabled');
});

test('密码错误：写入失败审计，租户与用户为空时回落到默认租户', async () => {
  const { service, auditService } = createService();

  await assert.rejects(() => service.login({ email: 'nobody@example.com', password: 'abc12345' }));

  assert.equal(auditService.events.length, 1);
  assert.equal(auditService.events[0].result, 'failure');
  assert.equal(auditService.events[0].actorUserId, null);
  assert.equal(auditService.events[0].tenantId, 1);
});

test('账号被禁用时刷新失败，且不再签发新 token', async () => {
  const userRepository = createUserRepository();
  const { service, refreshTokenRepository } = createService({ userRepository });
  const login = await service.login({ email: 'user@example.com', password: 'abc12345' });

  userRepository.findAccountById = async () => null;

  await assert.rejects(
    () => service.refresh({ refreshToken: login.refreshToken }),
    (error) => {
      assert.equal(error.code, ERROR_CODES.INVALID_REFRESH_TOKEN);
      return true;
    },
  );

  assert.equal(refreshTokenRepository.records.length, 1);
});

test('登出：物理删除当前 refresh token 记录，之后无法再刷新', async () => {
  const { service, refreshTokenRepository } = createService();
  const login = await service.login({ email: 'user@example.com', password: 'abc12345' });

  const result = await service.logout({ refreshToken: login.refreshToken });

  assert.equal(result.deleted, true);
  assert.equal(refreshTokenRepository.records.length, 0);
  await assert.rejects(
    () => service.refresh({ refreshToken: login.refreshToken }),
    (error) => {
      assert.equal(error.code, ERROR_CODES.INVALID_REFRESH_TOKEN);
      return true;
    },
  );
});

test('登出幂等：未知 token 或重复登出不报错也不改动数据', async () => {
  const { service, refreshTokenRepository } = createService();
  const login = await service.login({ email: 'user@example.com', password: 'abc12345' });

  const first = await service.logout({ refreshToken: login.refreshToken });
  const second = await service.logout({ refreshToken: login.refreshToken });
  const unknown = await service.logout({ refreshToken: 'unknown-token-000000000' });

  assert.equal(first.deleted, true);
  assert.equal(second.deleted, false);
  assert.equal(unknown.deleted, false);
  assert.equal(refreshTokenRepository.records.length, 0);
});

test('缺少 refresh token（Cookie 缺失）：刷新返回 401，登出不报错', async () => {
  const { service, refreshTokenRepository } = createService();

  await assert.rejects(
    () => service.refresh({ refreshToken: undefined }),
    (error) => {
      assert.ok(error instanceof DomainError);
      assert.equal(error.code, ERROR_CODES.INVALID_REFRESH_TOKEN);
      return true;
    },
  );

  const result = await service.logout({ refreshToken: undefined });

  assert.equal(result.deleted, false);
  assert.equal(refreshTokenRepository.records.length, 0);
});
