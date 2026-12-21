import { authService, profileService } from '../container.js';
import { auditContextFromRequest } from '../utils/audit-context.js';
import {
  clearRefreshCookie,
  readRefreshToken,
  setRefreshCookie,
} from '../utils/refresh-cookie.js';

function toResponse(session) {
  return {
    id: session.id,
    email: session.email,
    createdAt: new Date(session.createdAt).toISOString(),
    token: session.token,
    tokenType: session.tokenType,
    expiresIn: session.expiresIn,
  };
}

function sendSession(res, statusCode, session) {
  // 含 access token 的响应禁止缓存
  res.set('Cache-Control', 'no-store');
  res.status(statusCode).json({ code: 0, message: 'ok', data: toResponse(session) });
}

export async function register(req, res, next) {
  try {
    const session = await authService.register(req.body);

    sendSession(res, 201, session);
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const session = await authService.login(req.body, auditContextFromRequest(req));

    setRefreshCookie(res, session.refreshToken);
    sendSession(res, 200, session);
  } catch (error) {
    next(error);
  }
}

export async function refresh(req, res, next) {
  try {
    const session = await authService.refresh({ refreshToken: readRefreshToken(req) });

    setRefreshCookie(res, session.refreshToken);
    sendSession(res, 200, session);
  } catch (error) {
    next(error);
  }
}

export async function me(req, res, next) {
  try {
    const profile = await profileService.getProfile(req.auth.userId);

    res.set('Cache-Control', 'no-store');
    res.json({
      code: 0,
      message: 'ok',
      data: {
        ...profile,
        createdAt: new Date(profile.createdAt).toISOString(),
        lastLoginAt: profile.lastLoginAt ? new Date(profile.lastLoginAt).toISOString() : null,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function logout(req, res, next) {
  try {
    await authService.logout({ refreshToken: readRefreshToken(req) });

    clearRefreshCookie(res);
    res.json({ code: 0, message: 'ok', data: null });
  } catch (error) {
    next(error);
  }
}
