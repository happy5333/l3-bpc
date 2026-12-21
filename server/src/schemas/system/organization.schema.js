import { z } from 'zod';
import { entityStatusSchema } from './common.schema.js';

const orgCodeField = z
  .string({ required_error: '组织编码不能为空' })
  .trim()
  .min(2, '组织编码至少 2 个字符')
  .max(50, '组织编码不能超过 50 个字符')
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, '组织编码只能包含字母、数字、下划线和连字符');

const orgNameField = z
  .string({ required_error: '组织名称不能为空' })
  .trim()
  .min(1, '组织名称不能为空')
  .max(100, '组织名称不能超过 100 个字符');

const sortOrderField = z.coerce.number().int().min(0).max(9999).default(0);

export const createOrganizationSchema = z
  .object({
    parentId: z.coerce.number().int().positive().nullable().optional(),
    code: orgCodeField,
    name: orgNameField,
    type: z.enum(['company', 'department']),
    leaderUserId: z.coerce.number().int().positive().nullable().optional(),
    sortOrder: sortOrderField,
  })
  .strict();

// PATCH 语义：只允许改名称、负责人与排序
export const updateOrganizationSchema = z
  .object({
    name: orgNameField.optional(),
    leaderUserId: z.coerce.number().int().positive().nullable().optional(),
    sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined || value.leaderUserId !== undefined || value.sortOrder !== undefined,
    { message: '至少提交一个需要修改的字段' },
  );

export const listOrganizationsQuerySchema = z
  .object({
    keyword: z.string().trim().max(50).optional(),
  })
  .strict();

export const moveOrganizationSchema = z
  .object({
    parentId: z.coerce.number().int().positive().nullable(),
  })
  .strict();

export const updateOrganizationStatusSchema = z
  .object({
    status: entityStatusSchema,
  })
  .strict();
