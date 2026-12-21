import { AppError, ERROR_CODES } from '../utils/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function isSameHost(origin, host) {
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// SameSite=Strict 之外的纵深防御：拒绝跨站来源的写请求
export function createOriginCheck({ allowedOrigins = [] } = {}) {
  const allowed = new Set(allowedOrigins);

  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();

    const origin = req.get('origin');

    // 非浏览器客户端（curl、服务端调用）不带 Origin，交由 Cookie / 鉴权兜底
    if (!origin) return next();

    if (isSameHost(origin, req.get('host')) || allowed.has(origin)) return next();

    next(new AppError('请求来源不被允许', 403, ERROR_CODES.FORBIDDEN));
  };
}
