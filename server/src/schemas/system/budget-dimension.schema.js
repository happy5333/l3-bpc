import { z } from 'zod';

const DIMENSION_CODE_RE = /^[A-Z][A-Z0-9_]{1,29}$/;
const MEMBER_CODE_RE = /^[A-Za-z0-9-]{2,50}$/;

export const DIMENSION_CODE_REGEX = DIMENSION_CODE_RE;

export const budgetDimensionListQuerySchema = z.object({
  keyword: z.string().trim().max(50).optional(),
});

export const budgetDimensionCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(DIMENSION_CODE_RE, '维度编码需为 2–30 位大写字母、数字或下划线，且以字母开头'),
  name: z.string().trim().min(1).max(50),
  hasLevel: z.coerce.boolean().optional(),
  note: z.string().trim().max(200).optional().nullable(),
  sortOrder: z.coerce.number().int().min(-32768).max(32767).optional(),
});

export const budgetDimensionMemberListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  keyword: z.string().trim().max(100).optional(),
  status: z.enum(['all', 'enabled', 'disabled']).optional(),
});

export const budgetDimensionMemberCreateSchema = z.object({
  memberCode: z
    .string()
    .trim()
    .regex(MEMBER_CODE_RE, '成员编码需为 2–50 位字母、数字或短横线'),
  memberName: z.string().trim().min(1).max(100),
  parentId: z.coerce.number().int().positive().optional().nullable(),
  status: z.enum(['enabled', 'disabled']).optional(),
  sortOrder: z.coerce.number().int().min(-32768).max(32767).optional(),
});

// 成员编码创建后不可修改，schema 中不含 memberCode
export const budgetDimensionMemberUpdateSchema = z.object({
  memberName: z.string().trim().min(1).max(100).optional(),
  parentId: z.coerce.number().int().positive().optional().nullable(),
  status: z.enum(['enabled', 'disabled']).optional(),
  sortOrder: z.coerce.number().int().min(-32768).max(32767).optional(),
});

export const budgetDimensionMemberStatusSchema = z.object({
  status: z.enum(['enabled', 'disabled']),
});

export const budgetDimensionIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const budgetDimensionMemberParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  memberId: z.coerce.number().int().positive(),
});
