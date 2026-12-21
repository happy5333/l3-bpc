import { systemUserService } from '../../container.js';
import { auditContextFromRequest } from '../../utils/audit-context.js';

export async function list(req, res, next) {
  try {
    const data = await systemUserService.list(req.tenant.tenantId, req.query);
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function detail(req, res, next) {
  try {
    const data = await systemUserService.detail(req.tenant.tenantId, req.params.id);
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function create(req, res, next) {
  try {
    const data = await systemUserService.create(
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
    const data = await systemUserService.update(
      req.tenant.tenantId,
      req.params.id,
      req.body,
      auditContextFromRequest(req),
    );
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function updateStatus(req, res, next) {
  try {
    const data = await systemUserService.setStatus(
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

export async function assignRoles(req, res, next) {
  try {
    const data = await systemUserService.assignRoles(
      req.tenant.tenantId,
      req.params.id,
      req.body.roleIds,
      auditContextFromRequest(req),
    );
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    await systemUserService.resetPassword(
      req.tenant.tenantId,
      req.params.id,
      req.body,
      auditContextFromRequest(req),
    );
    res.json({ code: 0, message: 'ok', data: null });
  } catch (error) {
    next(error);
  }
}
