import { Router } from 'express';
import {
  authenticate,
  requirePermission,
  requireFieldEdit,
  tenantContext,
  budgetLineTemplateService,
  budgetSubItemService,
  budgetDimensionService,
} from '../container.js';
import { validateRequest } from '../middlewares/validate-request.js';
import { createBudgetLineTemplateController } from '../controllers/system/budget-line-template.controller.js';
import { createBudgetSubItemController } from '../controllers/system/budget-sub-item.controller.js';
import { createBudgetDimensionController } from '../controllers/system/budget-dimension.controller.js';
import { auditContextFromRequest } from '../utils/audit-context.js';
import {
  budgetLineTemplateCreateSchema,
  budgetLineTemplateIdParamSchema,
  budgetLineTemplateListQuerySchema,
  budgetLineTemplateStatusSchema,
  budgetLineTemplateUpdateSchema,
} from '../schemas/system/budget-line-template.schema.js';
import {
  budgetSubItemCreateSchema,
  budgetSubItemIdParamSchema,
  budgetSubItemListQuerySchema,
  budgetSubItemStatusSchema,
  budgetSubItemUpdateSchema,
} from '../schemas/system/budget-sub-item.schema.js';
import {
  budgetDimensionCreateSchema,
  budgetDimensionIdParamSchema,
  budgetDimensionListQuerySchema,
  budgetDimensionMemberCreateSchema,
  budgetDimensionMemberListQuerySchema,
  budgetDimensionMemberParamSchema,
  budgetDimensionMemberStatusSchema,
  budgetDimensionMemberUpdateSchema,
} from '../schemas/system/budget-dimension.schema.js';

const router = Router();

router.use(authenticate, tenantContext);

const controller = createBudgetLineTemplateController({
  budgetLineTemplateService,
  auditContextFromRequest,
});
const subItemController = createBudgetSubItemController({
  budgetSubItemService,
  auditContextFromRequest,
});
const dimensionController = createBudgetDimensionController({
  budgetDimensionService,
  auditContextFromRequest,
});

const can = requirePermission;
const canEdit = requireFieldEdit;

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
  canEdit('master.line-templates'),
  validateRequest({ body: budgetLineTemplateCreateSchema }),
  controller.create,
);
router.patch(
  '/line-templates/:lineId',
  can('lineTemplate:update'),
  canEdit('master.line-templates'),
  validateRequest({ params: budgetLineTemplateIdParamSchema, body: budgetLineTemplateUpdateSchema }),
  controller.update,
);
router.post(
  '/line-templates/:lineId/status',
  can('lineTemplate:status'),
  validateRequest({ params: budgetLineTemplateIdParamSchema, body: budgetLineTemplateStatusSchema }),
  controller.setStatus,
);

/* 预算明细子项（L3-BPC-SPEC-011 §5） */
router.get(
  '/sub-items',
  can('subItem:read'),
  validateRequest({ query: budgetSubItemListQuerySchema }),
  subItemController.list,
);
router.get(
  '/sub-items/:id',
  can('subItem:read'),
  validateRequest({ params: budgetSubItemIdParamSchema }),
  subItemController.detail,
);
router.post(
  '/sub-items',
  can('subItem:create'),
  canEdit('master.sub-items'),
  validateRequest({ body: budgetSubItemCreateSchema }),
  subItemController.create,
);
router.put(
  '/sub-items/:id',
  can('subItem:update'),
  canEdit('master.sub-items'),
  validateRequest({ params: budgetSubItemIdParamSchema, body: budgetSubItemUpdateSchema }),
  subItemController.update,
);
router.post(
  '/sub-items/:id/status',
  can('subItem:status'),
  validateRequest({ params: budgetSubItemIdParamSchema, body: budgetSubItemStatusSchema }),
  subItemController.setStatus,
);
router.delete(
  '/sub-items/:id',
  can('subItem:delete'),
  validateRequest({ params: budgetSubItemIdParamSchema }),
  subItemController.remove,
);

/* 预算维度维护（L3-BPC-SPEC-012 §5） */
router.get(
  '/dimensions',
  can('dimension:read'),
  validateRequest({ query: budgetDimensionListQuerySchema }),
  dimensionController.listDimensions,
);
router.post(
  '/dimensions',
  can('dimension:create'),
  canEdit('master.dimensions'),
  validateRequest({ body: budgetDimensionCreateSchema }),
  dimensionController.createDimension,
);
router.get(
  '/dimensions/:id/members',
  can('dimension:read'),
  validateRequest({ params: budgetDimensionIdParamSchema, query: budgetDimensionMemberListQuerySchema }),
  dimensionController.listMembers,
);
router.post(
  '/dimensions/:id/members',
  can('dimension:create'),
  canEdit('master.dimensions'),
  validateRequest({ params: budgetDimensionIdParamSchema, body: budgetDimensionMemberCreateSchema }),
  dimensionController.createMember,
);
router.patch(
  '/dimensions/:id/members/:memberId',
  can('dimension:update'),
  canEdit('master.dimensions'),
  validateRequest({ params: budgetDimensionMemberParamSchema, body: budgetDimensionMemberUpdateSchema }),
  dimensionController.updateMember,
);
router.post(
  '/dimensions/:id/members/:memberId/status',
  can('dimension:status'),
  validateRequest({ params: budgetDimensionMemberParamSchema, body: budgetDimensionMemberStatusSchema }),
  dimensionController.setMemberStatus,
);
router.delete(
  '/dimensions/:id/members/:memberId',
  can('dimension:delete'),
  validateRequest({ params: budgetDimensionMemberParamSchema }),
  dimensionController.removeMember,
);

export default router;
