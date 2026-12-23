import { DomainError, ERROR_CODES } from '../../utils/errors.js';

export function createBudgetLineTemplateController({ budgetLineTemplateService, auditContextFromRequest }) {
  return {
    async list(req, res, next) {
      try {
        const result = await budgetLineTemplateService.list(req.tenant.tenantId, req.validatedQuery);
        res.json({ code: 0, message: 'ok', data: result });
      } catch (error) {
        next(error);
      }
    },

    async detail(req, res, next) {
      try {
        const item = await budgetLineTemplateService.detail(req.tenant.tenantId, req.validatedParams.lineId);
        res.json({ code: 0, message: 'ok', data: item });
      } catch (error) {
        next(error);
      }
    },

    async create(req, res, next) {
      try {
        const item = await budgetLineTemplateService.create(
          req.tenant.tenantId,
          req.validatedBody,
          auditContextFromRequest(req),
        );
        res.status(201).json({ code: 0, message: 'ok', data: item });
      } catch (error) {
        next(error);
      }
    },

    async update(req, res, next) {
      try {
        const item = await budgetLineTemplateService.update(
          req.tenant.tenantId,
          req.validatedParams.lineId,
          req.validatedBody,
          auditContextFromRequest(req),
        );
        res.json({ code: 0, message: 'ok', data: item });
      } catch (error) {
        next(error);
      }
    },

    async setStatus(req, res, next) {
      try {
        const item = await budgetLineTemplateService.setStatus(
          req.tenant.tenantId,
          req.validatedParams.lineId,
          req.validatedBody.status,
          auditContextFromRequest(req),
        );
        res.json({ code: 0, message: 'ok', data: item });
      } catch (error) {
        next(error);
      }
    },
  };
}
