import { systemRoleService } from '../../container.js';
import { auditContextFromRequest } from '../../utils/audit-context.js';

export async function list(req, res, next) {
  try {
    const data = await systemRoleService.list(req.tenant.tenantId, req.query);
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function create(req, res, next) {
  try {
    const data = await systemRoleService.create(
      req.tenant.tenantId,
      req.body,
      auditContextFromRequest(req),
    );
    res.status(201).json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function update(req, res, next) {
  try {
    const tenantId = req.tenant.tenantId;
    const auditContext = auditContextFromRequest(req);
    const { status, ...profile } = req.body;

    if (profile.name !== undefined || profile.description !== undefined) {
      await systemRoleService.update(tenantId, req.params.id, profile, auditContext);
    }

    const data =
      status !== undefined
        ? await systemRoleService.setStatus(tenantId, req.params.id, status, auditContext)
        : await systemRoleService.detail(tenantId, req.params.id);

    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function updateStatus(req, res, next) {
  try {
    const data = await systemRoleService.setStatus(
      req.tenant.tenantId,
      req.params.id,
      req.body.status,
      auditContextFromRequest(req),
    );
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function remove(req, res, next) {
  try {
    await systemRoleService.remove(req.tenant.tenantId, req.params.id, auditContextFromRequest(req));
    res.json({ code: 0, message: 'ok', data: null });
  } catch (error) {
    next(error);
  }
}
