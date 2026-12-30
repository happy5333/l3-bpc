export function createBudgetSubItemController({ budgetSubItemService, auditContextFromRequest }) {
  return {
    async list(req, res, next) {
      try {
        const result = await budgetSubItemService.list(
          req.tenant.tenantId,
          req.validatedQuery,
          req.tenant.userId,
        );
        res.json({ code: 0, message: 'ok', data: result });
      } catch (error) {
        next(error);
      }
    },

    async detail(req, res, next) {
      try {
        const item = await budgetSubItemService.detail(
          req.tenant.tenantId,
          req.params.id,
          req.tenant.userId,
        );
        res.json({ code: 0, message: 'ok', data: item });
      } catch (error) {
        next(error);
      }
    },

    async create(req, res, next) {
      try {
        const item = await budgetSubItemService.create(
          req.tenant.tenantId,
          req.body,
          auditContextFromRequest(req),
        );
        res.status(201).json({ code: 0, message: 'ok', data: item });
      } catch (error) {
        next(error);
      }
    },

    async update(req, res, next) {
      try {
        const item = await budgetSubItemService.update(
          req.tenant.tenantId,
          req.params.id,
          req.body,
          auditContextFromRequest(req),
        );
        res.json({ code: 0, message: 'ok', data: item });
      } catch (error) {
        next(error);
      }
    },

    async setStatus(req, res, next) {
      try {
        const item = await budgetSubItemService.setStatus(
          req.tenant.tenantId,
          req.params.id,
          req.body.status,
          auditContextFromRequest(req),
        );
        res.json({ code: 0, message: 'ok', data: item });
      } catch (error) {
        next(error);
      }
    },

    async remove(req, res, next) {
      try {
        const result = await budgetSubItemService.remove(
          req.tenant.tenantId,
          req.params.id,
          auditContextFromRequest(req),
        );
        res.json({ code: 0, message: 'ok', data: result });
      } catch (error) {
        next(error);
      }
    },
  };
}
