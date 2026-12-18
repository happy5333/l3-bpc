import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { createAuthenticate } from '../src/middlewares/authenticate.js';
import { ERROR_CODES } from '../src/utils/errors.js';
import { JWT_AUDIENCE, JWT_ISSUER } from '../src/utils/token.js';

const secret = 'test_secret_at_least_32_characters_long';
const authState = { id: 42, tokenVersion: 0 };

function signToken(payload = {}, signOptions = {}) {
  return jwt.sign({ email: 'user@example.com', ver: 0, ...payload }, secret, {
    algorithm: 'HS256',
    subject: '42',
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: 900,
    ...signOptions,
  });
}

function run(authorization, state = authState) {
  return new Promise((resolve) => {
    const req = {
      get: (name) => (name.toLowerCase() === 'authorization' ? authorization : undefined),
    };
    const authenticate = createAuthenticate({
      secret,
      loadAuthState: async () => state,
    });

    authenticate(req, {}, (error) => resolve({ error, req }));
  });
}

test('合法 token 通过校验并注入 req.auth', async () => {
  const { error, req } = await run(`Bearer ${signToken()}`);

  assert.equal(error, undefined);
  assert.deepEqual(req.auth, { userId: 42, email: 'user@example.com' });
});

test('缺少 Authorization 头或格式错误时拒绝', async () => {
  const tokens = [undefined, '', 'Bearer', 'Bearer ', 'Bearer a b', 'Basic abc', 'Bearer .'];

  for (const authorization of tokens) {
    const { error } = await run(authorization);

    assert.equal(error.statusCode, 401);
    assert.equal(error.code, ERROR_CODES.UNAUTHORIZED);
  }
});

test('签名错误或已过期的 token 被拒绝', async () => {
  const wrongSignature = jwt.sign({ email: 'user@example.com' }, 'another_secret_at_least_32_characters', {
    algorithm: 'HS256',
    subject: '42',
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: 900,
  });
  const expired = signToken({}, { expiresIn: -10 });

  for (const token of [wrongSignature, expired]) {
    const { error } = await run(`Bearer ${token}`);

    assert.equal(error.statusCode, 401);
    assert.equal(error.code, ERROR_CODES.UNAUTHORIZED);
  }
});

test('算法白名单：拒绝 HS512 与 none', async () => {
  const hs512 = jwt.sign({ email: 'user@example.com' }, secret, {
    algorithm: 'HS512',
    subject: '42',
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: 900,
  });
  const none = jwt.sign({ email: 'user@example.com' }, '', {
    algorithm: 'none',
    subject: '42',
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: 900,
  });

  for (const token of [hs512, none]) {
    const { error } = await run(`Bearer ${token}`);

    assert.equal(error.statusCode, 401);
    assert.equal(error.code, ERROR_CODES.UNAUTHORIZED);
  }
});

test('alg=none 的大小写变体与无签名 token 均被拒绝', async () => {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const payload = encode({
    sub: '42',
    email: 'user@example.com',
    iss: JWT_ISSUER,
    aud: JWT_AUDIENCE,
    exp: Math.floor(Date.now() / 1000) + 900,
  });

  const tokens = ['none', 'None', 'NONE', 'nOnE'].flatMap((algorithm) => [
    `${encode({ alg: algorithm, typ: 'JWT' })}.${payload}.`,
    `${encode({ alg: algorithm, typ: 'JWT' })}.${payload}.ZmFrZQ`,
  ]);

  for (const token of tokens) {
    const { error } = await run(`Bearer ${token}`);

    assert.equal(error.statusCode, 401);
    assert.equal(error.code, ERROR_CODES.UNAUTHORIZED);
  }
});

test('sub 非正整数、email 缺失或 exp 缺失时拒绝', async () => {
  const cases = [
    jwt.sign({ email: 'user@example.com' }, secret, {
      algorithm: 'HS256',
      subject: '0',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: 900,
    }),
    jwt.sign({ email: 'user@example.com' }, secret, {
      algorithm: 'HS256',
      subject: 'abc',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: 900,
    }),
    jwt.sign({}, secret, {
      algorithm: 'HS256',
      subject: '42',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: 900,
    }),
    // 不带 expiresIn 即产出无 exp 的令牌
    jwt.sign({ email: 'user@example.com', ver: 0 }, secret, {
      algorithm: 'HS256',
      subject: '42',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    }),
  ];

  assert.equal(jwt.decode(cases[3]).exp, undefined);

  for (const token of cases) {
    const { error } = await run(`Bearer ${token}`);

    assert.equal(error.statusCode, 401);
    assert.equal(error.code, ERROR_CODES.UNAUTHORIZED);
  }
});

test('用途隔离：issuer / audience 不匹配的 token 被拒绝', async () => {
  const tokens = [
    signToken({}, { audience: 'bpc-reset' }),
    signToken({}, { issuer: 'someone-else' }),
    jwt.sign({ email: 'user@example.com' }, secret, {
      algorithm: 'HS256',
      subject: '42',
      expiresIn: 900,
    }),
  ];

  for (const token of tokens) {
    const { error } = await run(`Bearer ${token}`);

    assert.equal(error.statusCode, 401);
    assert.equal(error.code, ERROR_CODES.UNAUTHORIZED);
  }
});

test('令牌版本不匹配或用户已不存在时拒绝', async () => {
  const stale = signToken({ ver: 0 });

  const mismatched = await run(`Bearer ${stale}`, { id: 42, tokenVersion: 1 });
  assert.equal(mismatched.error.statusCode, 401);
  assert.equal(mismatched.error.code, ERROR_CODES.UNAUTHORIZED);

  const missingUser = await run(`Bearer ${stale}`, null);
  assert.equal(missingUser.error.statusCode, 401);
  assert.equal(missingUser.error.code, ERROR_CODES.UNAUTHORIZED);
});

test('版本号一致时通过：token 中的 ver 必须等于库中 token_version', async () => {
  const token = signToken({ ver: 3 });

  const accepted = await run(`Bearer ${token}`, { id: 42, tokenVersion: 3 });
  assert.equal(accepted.error, undefined);
  assert.equal(accepted.req.auth.userId, 42);

  const rejected = await run(`Bearer ${token}`, { id: 42, tokenVersion: 4 });
  assert.equal(rejected.error.statusCode, 401);
});
