import { budgetCycleService } from '../../container.js';
import { auditContextFromRequest } from '../../utils/audit-context.js';

export async function list(req, res, next) {
  try {
    const data = await budgetCycleService.list(req.tenant.tenantId, req.query);
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function options(req, res, next) {
  try {
    const data = await budgetCycleService.options(req.tenant.tenantId);
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function create(req, res, next) {
  try {
    const data = await budgetCycleService.create(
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
    const data = await budgetCycleService.update(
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
    const data = await budgetCycleService.setStatus(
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

export async function setCurrent(req, res, next) {
  try {
    const data = await budgetCycleService.setCurrent(
      req.tenant.tenantId,
      req.params.id,
      req.body.isCurrent,
      auditContextFromRequest(req),
    );
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function remove(req, res, next) {
  try {
    await budgetCycleService.remove(req.tenant.tenantId, req.params.id, auditContextFromRequest(req));
    res.json({ code: 0, message: 'ok', data: null });
  } catch (error) {
    next(error);
  }
}
