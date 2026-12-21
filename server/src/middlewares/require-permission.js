import { AppError, ERROR_CODES } from '../utils/errors.js';

export function createRequirePermission({ permissionService }) {
  return function requirePermission(code) {
    return async function permissionGuard(req, _res, next) {
      try {
        if (!req.tenant) {
          next(new AppError('缺少租户上下文', 403, ERROR_CODES.TENANT_CONTEXT_MISSING));
          return;
        }

        const allowed = await permissionService.hasPermission(req.tenant.tenantId, req.tenant.userId, code);

        if (!allowed) {
          next(new AppError('没有该操作的权限', 403, ERROR_CODES.FORBIDDEN));
          return;
        }

        next();
      } catch (error) {
        next(error);
      }
    };
  };
}
