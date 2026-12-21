import { z } from 'zod';
import { entityStatusSchema, paginationShape } from './common.schema.js';

const roleCodeField = z
  .string({ required_error: '角色编码不能为空' })
  .trim()
  .min(2, '角色编码至少 2 个字符')
  .max(50, '角色编码不能超过 50 个字符')
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9_-]*$/,
    '角色编码只能包含字母、数字、下划线和连字符，且以字母或数字开头',
  );

const roleNameField = z
  .string({ required_error: '角色名称不能为空' })
  .trim()
  .min(1, '角色名称不能为空')
  .max(100, '角色名称不能超过 100 个字符');

const descriptionField = z.string().trim().max(500, '描述不能超过 500 个字符').default('');

export const listRolesQuerySchema = z
  .object({
    keyword: z.string().trim().max(50).optional(),
    status: entityStatusSchema.optional(),
    ...paginationShape,
  })
  .strict();

export const createRoleSchema = z
  .object({
    code: roleCodeField,
    name: roleNameField,
    description: descriptionField,
  })
  .strict();

// PATCH 语义：名称、描述、状态均按需提交
export const updateRoleSchema = z
  .object({
    name: roleNameField.optional(),
    description: z.string().trim().max(500, '描述不能超过 500 个字符').optional(),
    status: entityStatusSchema.optional(),
  })
  .strict()
  .refine(
    (value) => value.name !== undefined || value.description !== undefined || value.status !== undefined,
    { message: '至少提交一个需要修改的字段' },
  );

export const updateRoleStatusSchema = z
  .object({
    status: entityStatusSchema,
  })
  .strict();
