import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { createTokenSigner, generateRefreshToken, hashRefreshToken } from '../src/utils/token.js';

const secret = 'test_secret_at_least_32_characters_long';
const expiresIn = 900;

test('签发的 access token 可验证且只包含最小声明', () => {
  const signAccessToken = createTokenSigner({ secret, expiresIn });
  const token = signAccessToken({ id: 7, email: 'user@example.com' });

  assert.equal(token.split('.').length, 3);
  assert.equal(jwt.decode(token, { complete: true }).header.alg, 'HS256');

  const payload = jwt.verify(token, secret, {
    algorithms: ['HS256'],
    issuer: 'bpc-auth',
    audience: 'bpc-api',
  });
  assert.equal(payload.sub, '7');
  assert.equal(payload.email, 'user@example.com');
  assert.equal(payload.iss, 'bpc-auth');
  assert.equal(payload.aud, 'bpc-api');
  assert.equal(payload.ver, 0);
  assert.equal(payload.exp - payload.iat, expiresIn);
  assert.equal(payload.password, undefined);
  assert.equal(payload.passwordHash, undefined);
});

test('签发时携带用户当前令牌版本，用于改密后立即作废旧 access token', () => {
  const signAccessToken = createTokenSigner({ secret, expiresIn });
  const token = signAccessToken({ id: 9, email: 'user@example.com', tokenVersion: 3 });

  assert.equal(jwt.decode(token).ver, 3);
});

test('使用不同密钥无法验证 token', () => {
  const signAccessToken = createTokenSigner({ secret, expiresIn });
  const token = signAccessToken({ id: 8, email: 'other@example.com' });

  assert.throws(() => jwt.verify(token, 'another_secret_at_least_32_characters'));
});

test('refresh token 随机生成且哈希稳定、不可逆', () => {
  const first = generateRefreshToken();
  const second = generateRefreshToken();

  assert.notEqual(first, second);
  assert.ok(first.length >= 32);
  assert.equal(hashRefreshToken(first), hashRefreshToken(first));
  assert.match(hashRefreshToken(first), /^[0-9a-f]{64}$/);
  assert.notEqual(hashRefreshToken(first), first);
});
