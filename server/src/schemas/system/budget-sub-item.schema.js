import { z } from 'zod';

const CODE_RE = /^[A-Za-z0-9-]{2,50}$/;
const DIM_RE = /^[A-Z][A-Z0-9_]{0,29}$/;

export const SUB_ITEM_UNITS = ['元/晚', '元/次', '元/天', '元/人·月', '元/月', '元/年'];
export const SUB_ITEM_FILL_MODES = ['standard', 'manual', 'pending'];

const dimsSchema = z
  .array(z.string().trim().regex(DIM_RE, '维度编码需为大写字母数字下划线，1–30 字'))
  .max(8)
  .optional();

export const budgetSubItemListQuerySchema = z.object({
  lineTemplateId: z.coerce.number().int().positive(),
  page: z.coerce.number().int().min(1).max(10000).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  keyword: z.string().trim().max(100).optional(),
  status: z.enum(['all', 'enabled', 'disabled']).optional(),
});

export const budgetSubItemCreateSchema = z.object({
  lineTemplateId: z.coerce.number().int().positive(),
  code: z.string().trim().min(2).max(50).regex(CODE_RE, '编码需为 2–50 位字母、数字或短横线'),
  name: z.string().trim().min(1).max(100),
  unit: z.enum(SUB_ITEM_UNITS),
  fillMode: z.enum(SUB_ITEM_FILL_MODES),
  dims: dimsSchema,
  standardId: z.coerce.number().int().positive().optional().nullable(),
  required: z.coerce.boolean().optional(),
  inTotal: z.coerce.boolean().optional(),
  sortOrder: z.coerce.number().int().min(-32768).max(32767).optional(),
  description: z.string().trim().max(500).optional(),
});

export const budgetSubItemUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  unit: z.enum(SUB_ITEM_UNITS).optional(),
  fillMode: z.enum(SUB_ITEM_FILL_MODES).optional(),
  dims: dimsSchema.nullable(),
  standardId: z.coerce.number().int().positive().optional().nullable(),
  required: z.coerce.boolean().optional(),
  inTotal: z.coerce.boolean().optional(),
  sortOrder: z.coerce.number().int().min(-32768).max(32767).optional(),
  description: z.string().trim().max(500).optional().nullable(),
});

export const budgetSubItemStatusSchema = z.object({
  status: z.enum(['enabled', 'disabled']),
});

export const budgetSubItemIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});
