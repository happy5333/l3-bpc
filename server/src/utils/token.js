import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';

// 令牌用途隔离：签发与校验都必须带同一组 iss/aud，
// 避免将来同密钥签发的其它用途令牌（如密码重置）被当作 access token 使用
export const JWT_ALGORITHM = 'HS256';
export const JWT_ISSUER = 'bpc-auth';
export const JWT_AUDIENCE = 'bpc-api';

export function createTokenSigner({ secret, expiresIn }) {
  return function signAccessToken(user) {
    return jwt.sign({ email: user.email, ver: user.tokenVersion ?? 0 }, secret, {
      algorithm: JWT_ALGORITHM,
      subject: String(user.id),
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn,
    });
  };
}

export function generateRefreshToken() {
  return randomBytes(32).toString('base64url');
}

export function hashRefreshToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

// 找回密码的一次性链接令牌：与 refresh token 同强度、同摘要口径，DB 只存摘要
export function generatePasswordResetToken() {
  return randomBytes(32).toString('base64url');
}

export function hashPasswordResetToken(token) {
  return createHash('sha256').update(token).digest('hex');
}
