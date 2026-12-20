import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loginSchema,
  registerSchema,
  forgotPasswordSchema,
  verifyResetTokenSchema,
  resetPasswordSchema,
} from '../src/schemas/auth.schema.js';

test('合法邮箱与密码通过校验，邮箱被 trim 并转小写', () => {
  const result = registerSchema.safeParse({ email: '  User@Example.COM ', password: 'abc12345' });

  assert.equal(result.success, true);
  assert.equal(result.data.email, 'user@example.com');
});

test('邮箱格式非法被拒绝', () => {
  const result = registerSchema.safeParse({ email: 'not-an-email', password: 'abc12345' });

  assert.equal(result.success, false);
  assert.equal(result.error.issues[0].message, '邮箱格式不正确');
});

test('密码少于 8 位被拒绝', () => {
  const result = registerSchema.safeParse({ email: 'user@example.com', password: 'abc1234' });

  assert.equal(result.success, false);
});

test('纯字母密码被拒绝', () => {
  const result = registerSchema.safeParse({ email: 'user@example.com', password: 'abcdefgh' });

  assert.equal(result.success, false);
});

test('纯数字密码被拒绝', () => {
  const result = registerSchema.safeParse({ email: 'user@example.com', password: '12345678' });

  assert.equal(result.success, false);
});

test('64 位且含字母数字的密码通过校验', () => {
  const password = `a1${'x'.repeat(62)}`;
  const result = registerSchema.safeParse({ email: 'user@example.com', password });

  assert.equal(result.success, true);
  assert.equal(password.length, 64);
});

test('超过 64 位的密码被拒绝', () => {
  const password = `a1${'x'.repeat(63)}`;
  const result = registerSchema.safeParse({ email: 'user@example.com', password });

  assert.equal(result.success, false);
});

test('超过 72 字节的密码被拒绝，避免 bcrypt 静默截断', () => {
  const password = `a1${'中'.repeat(24)}`;

  assert.equal(password.length, 26);
  assert.equal(Buffer.byteLength(password, 'utf8'), 74);

  const result = registerSchema.safeParse({ email: 'user@example.com', password });

  assert.equal(result.success, false);
  assert.equal(result.error.issues[0].message, '密码 UTF-8 长度不能超过 72 字节');
});

test('登录也拒绝超过 72 字节的密码，文案与注册一致', () => {
  const password = `a1${'中'.repeat(24)}`;

  assert.equal(Buffer.byteLength(password, 'utf8'), 74);

  const result = loginSchema.safeParse({ email: 'user@example.com', password });

  assert.equal(result.success, false);
  assert.equal(result.error.issues[0].message, '密码 UTF-8 长度不能超过 72 字节');
});

test('登录密码超过 64 字符时提示长度而非复杂度', () => {
  const result = loginSchema.safeParse({ email: 'user@example.com', password: `a1${'x'.repeat(64)}` });

  assert.equal(result.success, false);
  assert.equal(result.error.issues[0].message, '密码长度不能超过 64 个字符');
});

test('未知字段被拒绝', () => {
  const result = registerSchema.safeParse({
    email: 'user@example.com',
    password: 'abc12345',
    role: 'admin',
  });

  assert.equal(result.success, false);
});

test('T-11：申请重置的邮箱被 trim 并转小写', () => {
  const result = forgotPasswordSchema.safeParse({ email: '  User@Example.COM ' });

  assert.equal(result.success, true);
  assert.equal(result.data.email, 'user@example.com');
});

test('T-11：申请重置拒绝非法邮箱与未知字段', () => {
  assert.equal(forgotPasswordSchema.safeParse({ email: 'not-an-email' }).success, false);
  assert.equal(
    forgotPasswordSchema.safeParse({ email: 'user@example.com', token: 'x' }).success,
    false,
  );
});

test('T-11：校验令牌拒绝空串，超长令牌被拒', () => {
  assert.equal(verifyResetTokenSchema.safeParse({ token: '' }).success, false);
  assert.equal(verifyResetTokenSchema.safeParse({ token: 'a'.repeat(129) }).success, false);
  assert.equal(verifyResetTokenSchema.safeParse({ token: 'a'.repeat(128) }).success, true);
});

test('T-10：重置密码的密码规则与注册完全一致', () => {
  const token = 'opaque-token';

  for (const password of ['abcdefgh', '12345678', 'abc1234', `a1${'x'.repeat(63)}`]) {
    const reset = resetPasswordSchema.safeParse({ token, password });
    const register = registerSchema.safeParse({ email: 'user@example.com', password });

    assert.equal(reset.success, register.success, `密码 ${password} 的两个 schema 结论应一致`);
  }
});

test('T-10：重置密码拒绝超过 72 字节的密码，文案与注册一致', () => {
  const password = `a1${'中'.repeat(24)}`;
  const result = resetPasswordSchema.safeParse({ token: 'opaque-token', password });

  assert.equal(result.success, false);
  assert.equal(result.error.issues[0].message, '密码 UTF-8 长度不能超过 72 字节');
});

test('T-10：重置请求缺少令牌或密码均被拒绝', () => {
  assert.equal(resetPasswordSchema.safeParse({ password: 'abc12345' }).success, false);
  assert.equal(resetPasswordSchema.safeParse({ token: 'opaque-token' }).success, false);
});
