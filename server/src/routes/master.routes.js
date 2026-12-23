import { Router } from 'express';
import { authenticate, requirePermission, tenantContext, budgetLineTemplateService } from '../container.js';
import { validateRequest } from '../middlewares/validate-request.js';
import { createBudgetLineTemplateController } from '../controllers/system/budget-line-template.controller.js';
import { auditContextFromRequest } from '../utils/audit-context.js';
import {
  budgetLineTemplateCreateSchema,
  budgetLineTemplateIdParamSchema,
  budgetLineTemplateListQuerySchema,
  budgetLineTemplateStatusSchema,
  budgetLineTemplateUpdateSchema,
} from '../schemas/system/budget-line-template.schema.js';

const router = Router();

router.use(authenticate, tenantContext);

const controller = createBudgetLineTemplateController({
  budgetLineTemplateService,
  auditContextFromRequest,
});

const can = requirePermission;

/* 预算行项目主数据（L3-BPC-SPEC-010 §6） */
router.get(
  '/line-templates',
  can('lineTemplate:read'),
  validateRequest({ query: budgetLineTemplateListQuerySchema }),
  controller.list,
);
router.get(
  '/line-templates/:lineId',
  can('lineTemplate:read'),
  validateRequest({ params: budgetLineTemplateIdParamSchema }),
  controller.detail,
);
router.post(
  '/line-templates',
  can('lineTemplate:create'),
  validateRequest({ body: budgetLineTemplateCreateSchema }),
  controller.create,
);
router.patch(
  '/line-templates/:lineId',
  can('lineTemplate:update'),
  validateRequest({ params: budgetLineTemplateIdParamSchema, body: budgetLineTemplateUpdateSchema }),
  controller.update,
);
router.post(
  '/line-templates/:lineId/status',
  can('lineTemplate:status'),
  validateRequest({ params: budgetLineTemplateIdParamSchema, body: budgetLineTemplateStatusSchema }),
  controller.setStatus,
);

export default router;
