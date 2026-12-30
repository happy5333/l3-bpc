import { AppError, ERROR_CODES } from '../utils/errors.js';

// 系统字段始终放行：主键、租户、审计列不参与字段权限校验
const SYSTEM_FIELDS = new Set([
  'id',
  'tenantId', 'tenant_id',
  'createdAt', 'created_at',
  'updatedAt', 'updated_at',
  'createdBy', 'created_by',
  'updatedBy', 'updated_by',
]);

function toSnakeCase(name) {
  return name.replace(/([A-Z])/g, '_$1').toLowerCase();
}

/**
 * 字段级编辑权限拦截：请求体中出现的字段必须全部落在「可编辑」白名单内。
 * 挂载位置：requirePermission 之后、controller 之前。
 */
export function createRequireFieldEdit({ fieldPermissionService }) {
  return function requireFieldEdit(menuCode) {
    return async function fieldEditGuard(req, _res, next) {
      try {
        if (!req.tenant) {
          next(new AppError('缺少租户上下文', 403, ERROR_CODES.TENANT_CONTEXT_MISSING));
          return;
        }

        const editable = await fieldPermissionService.getEditableFields(
          req.tenant.tenantId,
          req.tenant.userId,
          menuCode,
        );

        if (editable === null) {
          next();
          return;
        }

        const bodyFields = Object.keys(req.body ?? {});
        const forbidden = bodyFields.filter((field) => {
          if (SYSTEM_FIELDS.has(field)) return false;
          return !editable.has(toSnakeCase(field));
        });

        if (forbidden.length > 0) {
          next(
            new AppError(
              `无权限编辑字段：${forbidden.join(', ')}`,
              403,
              ERROR_CODES.FIELD_EDIT_FORBIDDEN,
            ),
          );
          return;
        }

        next();
      } catch (error) {
        next(error);
      }
    };
  };
}
