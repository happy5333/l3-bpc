import jwt from 'jsonwebtoken';
import { AppError, ERROR_CODES } from '../utils/errors.js';
import { JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER } from '../utils/token.js';

export function createAuthenticate({ secret, loadAuthState }) {
  return async function authenticate(req, _res, next) {
    const parts = (req.get('authorization') ?? '').split(' ');
    const [scheme, token] = parts;

    if (parts.length !== 2 || scheme !== 'Bearer' || !token) {
      next(new AppError('缺少访问令牌', 401, ERROR_CODES.UNAUTHORIZED));
      return;
    }

    try {
      const payload = jwt.verify(token, secret, {
        algorithms: [JWT_ALGORITHM],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });

      // jsonwebtoken 只在 exp 存在时校验它，缺失 exp 的 token 会永不过期，此处显式要求存在
      if (
        typeof payload !== 'object' ||
        payload === null ||
        typeof payload.sub !== 'string' ||
        !/^[1-9]\d*$/.test(payload.sub) ||
        typeof payload.email !== 'string' ||
        typeof payload.exp !== 'number'
      ) {
        throw new Error('invalid payload');
      }

      const userId = Number(payload.sub);

      // 比对令牌版本：密码变更等场景递增 token_version，即可立即作废该用户已签发的全部 access token
      const authState = await loadAuthState(userId);

      if (!authState || (payload.ver ?? 0) !== authState.tokenVersion) {
        throw new Error('token version mismatch');
      }

      req.auth = { userId, email: payload.email };
    } catch {
      next(new AppError('访问令牌无效或已过期', 401, ERROR_CODES.UNAUTHORIZED));
      return;
    }

    next();
  };
}
