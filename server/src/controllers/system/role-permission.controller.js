import { rolePermissionConfigService } from '../../container.js';
import { auditContextFromRequest } from '../../utils/audit-context.js';

export async function get(req, res, next) {
  try {
    const data = await rolePermissionConfigService.get(req.tenant.tenantId, req.params.roleId);

    // 权限配置随角色实时变化，禁止中间层缓存
    res.set('Cache-Control', 'no-store');
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function save(req, res, next) {
  try {
    const data = await rolePermissionConfigService.save(
      req.tenant.tenantId,
      req.params.roleId,
      req.body,
      auditContextFromRequest(req),
    );

    res.set('Cache-Control', 'no-store');
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}
