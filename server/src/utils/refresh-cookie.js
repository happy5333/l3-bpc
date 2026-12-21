import { parse, serialize } from 'cookie';
import { isProduction } from '../config/env.js';

export const REFRESH_COOKIE_NAME = 'bpc_refresh_token';

// 会话 Cookie：不设置 maxAge / expires，关闭浏览器即失效
const baseOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: isProduction,
  path: '/api/auth',
};

export function readRefreshToken(req) {
  const cookies = req.headers.cookie ? parse(req.headers.cookie) : {};

  return cookies[REFRESH_COOKIE_NAME];
}

export function setRefreshCookie(res, refreshToken) {
  res.append('Set-Cookie', serialize(REFRESH_COOKIE_NAME, refreshToken, baseOptions));
}

export function clearRefreshCookie(res) {
  res.append('Set-Cookie', serialize(REFRESH_COOKIE_NAME, '', { ...baseOptions, maxAge: 0 }));
}
