import { AppError, ERROR_CODES } from '../utils/errors.js';

// 租户上下文只从服务端用户记录读取，接口层不接受前端传入的 tenantId
export function createTenantContext({ userRepository }) {
  return async function tenantContext(req, _res, next) {
    try {
      const account = await userRepository.findAccountById(req.auth.userId);

      if (!account || !account.tenantId) {
        next(new AppError('缺少租户上下文', 403, ERROR_CODES.TENANT_CONTEXT_MISSING));
        return;
      }

      if (account.status !== 'enabled') {
        next(new AppError('账号已禁用', 403, ERROR_CODES.ACCOUNT_DISABLED));
        return;
      }

      req.tenant = {
        tenantId: account.tenantId,
        userId: account.id,
        email: account.email,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}
