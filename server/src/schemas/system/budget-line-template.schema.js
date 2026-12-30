import { z } from 'zod';

const CODE_RE = /^[A-Za-z0-9-]{2,50}$/;

export const budgetLineTemplateListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  keyword: z.string().trim().max(100).optional(),
  status: z.enum(['all', 'enabled', 'disabled']).optional(),
  budgetType: z.enum(['all', 'revenue', 'cost', 'salary', 'expense', 'stat']).optional(),
});

export const budgetLineTemplateCreateSchema = z.object({
  code: z.string().trim().min(2).max(50).regex(CODE_RE, '编码需为 2–50 位字母、数字或短横线'),
  name: z.string().trim().min(1).max(100),
  budgetType: z.enum(['revenue', 'cost', 'salary', 'expense', 'stat']),
  subjectCode: z.string().trim().max(50).optional().or(z.literal('')),
  description: z.string().trim().max(500).optional(),
  sortOrder: z.coerce.number().int().min(-32768).max(32767).optional(),
  enableSub: z.coerce.boolean().optional(),
});

export const budgetLineTemplateUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  subjectCode: z.string().trim().max(50).optional().or(z.literal('')).nullable(),
  description: z.string().trim().max(500).optional().nullable(),
  sortOrder: z.coerce.number().int().min(-32768).max(32767).optional(),
  enableSub: z.coerce.boolean().optional(),
});

export const budgetLineTemplateStatusSchema = z.object({
  status: z.enum(['enabled', 'disabled']),
});

export const budgetLineTemplateIdParamSchema = z.object({
  lineId: z.coerce.number().int().positive(),
});
