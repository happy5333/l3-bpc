export function createBudgetDimensionController({
  budgetDimensionService,
  auditContextFromRequest,
}) {
  return {
    async listDimensions(req, res, next) {
      try {
        const result = await budgetDimensionService.listDimensions(
          req.tenant.tenantId,
          req.validatedQuery,
          req.tenant.userId,
        );
        res.json({ code: 0, message: 'ok', data: result });
      } catch (error) {
        next(error);
      }
    },

    async createDimension(req, res, next) {
      try {
        const item = await budgetDimensionService.createDimension(
          req.tenant.tenantId,
          req.body,
          auditContextFromRequest(req),
        );
        res.status(201).json({ code: 0, message: 'ok', data: item });
      } catch (error) {
        next(error);
      }
    },

    async listMembers(req, res, next) {
      try {
        const result = await budgetDimensionService.listMembers(
          req.tenant.tenantId,
          req.params.id,
          req.validatedQuery,
          req.tenant.userId,
        );
        res.json({ code: 0, message: 'ok', data: result });
      } catch (error) {
        next(error);
      }
    },

    async createMember(req, res, next) {
      try {
        const item = await budgetDimensionService.createMember(
          req.tenant.tenantId,
          req.params.id,
          req.body,
          auditContextFromRequest(req),
        );
        res.status(201).json({ code: 0, message: 'ok', data: item });
      } catch (error) {
        next(error);
      }
    },

    async updateMember(req, res, next) {
      try {
        const item = await budgetDimensionService.updateMember(
          req.tenant.tenantId,
          req.params.id,
          req.params.memberId,
          req.body,
          auditContextFromRequest(req),
        );
        res.json({ code: 0, message: 'ok', data: item });
      } catch (error) {
        next(error);
      }
    },

    async setMemberStatus(req, res, next) {
      try {
        const item = await budgetDimensionService.setMemberStatus(
          req.tenant.tenantId,
          req.params.id,
          req.params.memberId,
          req.body.status,
          auditContextFromRequest(req),
        );
        res.json({ code: 0, message: 'ok', data: item });
      } catch (error) {
        next(error);
      }
    },

    async removeMember(req, res, next) {
      try {
        const result = await budgetDimensionService.removeMember(
          req.tenant.tenantId,
          req.params.id,
          req.params.memberId,
          auditContextFromRequest(req),
        );
        res.json({ code: 0, message: 'ok', data: result });
      } catch (error) {
        next(error);
      }
    },
  };
}
