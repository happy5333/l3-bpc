import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthService } from '../src/services/auth.service.js';
import { hashPassword, verifyPassword } from '../src/utils/password.js';
import { DomainError, ERROR_CODES } from '../src/utils/errors.js';

function createFakeRepository() {
  const users = new Map();
  let nextId = 1;

  return {
    users,
    async createUser({ email, passwordHash }) {
      if (users.has(email)) {
        const error = new Error('Duplicate entry');
        error.code = 'ER_DUP_ENTRY';
        throw error;
      }

      const user = { id: nextId++, email, createdAt: new Date('2026-12-13T00:00:00.000Z') };
      users.set(email, { ...user, passwordHash });
      return user;
    },
  };
}

const expiresIn = 900;
const signAccessToken = (user) => `token-${user.id}`;

test('注册成功：邮箱规范化，密码以 bcrypt 哈希落库，并签发 token', async () => {
  const userRepository = createFakeRepository();
  const service = createAuthService({ userRepository, hashPassword, signAccessToken, expiresIn });

  const result = await service.register({ email: 'User@Example.com', password: 'abc12345' });
  const saved = userRepository.users.get('user@example.com');

  assert.equal(result.email, 'user@example.com');
  assert.equal(typeof result.id, 'number');
  assert.equal(result.token, 'token-1');
  assert.equal(result.tokenType, 'Bearer');
  assert.equal(result.expiresIn, 900);
  assert.notEqual(saved.passwordHash, 'abc12345');
  assert.match(saved.passwordHash, /^\$2[aby]\$/);
  assert.equal(await verifyPassword('abc12345', saved.passwordHash), true);
  assert.equal(await verifyPassword('wrong12345', saved.passwordHash), false);
});

test('邮箱重复时转换为 409 业务错误', async () => {
  const userRepository = createFakeRepository();
  const service = createAuthService({
    userRepository,
    hashPassword: async () => 'hashed',
    signAccessToken,
    expiresIn,
  });

  await service.register({ email: 'user@example.com', password: 'abc12345' });

  await assert.rejects(
    () => service.register({ email: 'USER@example.com ', password: 'abc12345' }),
    (error) => {
      assert.ok(error instanceof DomainError);
      assert.equal(error.code, ERROR_CODES.EMAIL_EXISTS);
      assert.equal(error.message, '该邮箱已被注册');
      return true;
    },
  );
});

test('非唯一键冲突的数据库错误原样抛出', async () => {
  const userRepository = {
    async createUser() {
      const error = new Error('connect ECONNREFUSED');
      error.code = 'ECONNREFUSED';
      throw error;
    },
  };
  const service = createAuthService({
    userRepository,
    hashPassword: async () => 'hashed',
    signAccessToken,
    expiresIn,
  });

  await assert.rejects(
    () => service.register({ email: 'user@example.com', password: 'abc12345' }),
    (error) => {
      assert.equal(error.code, 'ECONNREFUSED');
      assert.equal(error instanceof DomainError, false);
      return true;
    },
  );
});
