import { systemOrganizationService } from '../../container.js';
import { auditContextFromRequest } from '../../utils/audit-context.js';

export async function tree(req, res, next) {
  try {
    const data = await systemOrganizationService.tree(
      req.tenant.tenantId,
      req.validatedQuery ?? {},
    );
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function create(req, res, next) {
  try {
    const data = await systemOrganizationService.create(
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
    const data = await systemOrganizationService.update(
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

export async function move(req, res, next) {
  try {
    const data = await systemOrganizationService.move(
      req.tenant.tenantId,
      req.params.id,
      req.body.parentId,
      auditContextFromRequest(req),
    );
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function updateStatus(req, res, next) {
  try {
    const data = await systemOrganizationService.setStatus(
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
    await systemOrganizationService.remove(
      req.tenant.tenantId,
      req.params.id,
      auditContextFromRequest(req),
    );
    res.json({ code: 0, message: 'ok', data: null });
  } catch (error) {
    next(error);
  }
}
