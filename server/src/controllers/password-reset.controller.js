import { passwordResetService } from '../container.js';
import { auditContextFromRequest } from '../utils/audit-context.js';
import { clearRefreshCookie } from '../utils/refresh-cookie.js';

function sendNoStore(res, body, statusCode = 200) {
  res.set('Cache-Control', 'no-store');
  res.status(statusCode).json(body);
}

export async function forgot(req, res, next) {
  try {
    const result = await passwordResetService.requestReset(
      { email: req.body.email },
      auditContextFromRequest(req),
    );

    sendNoStore(res, { code: 0, message: 'ok', data: { accepted: result.accepted } });
  } catch (error) {
    next(error);
  }
}

export async function verify(req, res, next) {
  try {
    const result = await passwordResetService.verifyToken({ token: req.body.token });

    // 不可用时仍返回 200：该接口是页面初始化的状态查询，由前端内联渲染
    sendNoStore(res, { code: 0, message: 'ok', data: result });
  } catch (error) {
    next(error);
  }
}

export async function reset(req, res, next) {
  try {
    await passwordResetService.resetPassword(
      { token: req.body.token, password: req.body.password },
      auditContextFromRequest(req),
    );

    // 旧会话已物理删除，同时清掉浏览器中残留的会话 Cookie
    clearRefreshCookie(res);
    sendNoStore(res, { code: 0, message: 'ok', data: { reset: true } });
  } catch (error) {
    next(error);
  }
}
