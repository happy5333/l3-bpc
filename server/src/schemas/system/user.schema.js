import { z } from 'zod';
import { entityStatusSchema, idParamSchema, paginationShape, passwordField } from './common.schema.js';

const emailField = z
  .string({ required_error: '邮箱不能为空' })
  .trim()
  .toLowerCase()
  .email('邮箱格式不正确')
  .max(320, '邮箱长度不能超过 320 个字符');

const displayNameField = z
  .string({ required_error: '显示名不能为空' })
  .trim()
  .min(1, '显示名不能为空')
  .max(50, '显示名不能超过 50 个字符');

const roleIdsField = z
  .array(z.coerce.number().int().positive())
  .min(1, '至少选择一个角色')
  .max(20, '单个用户最多分配 20 个角色');

const organizationIdField = z.coerce.number().int().positive().nullable().optional();

export const listUsersQuerySchema = z
  .object({
    keyword: z.string().trim().max(50).optional(),
    status: entityStatusSchema.optional(),
    roleId: z.coerce.number().int().positive().optional(),
    organizationId: z.coerce.number().int().positive().optional(),
    includeSubtree: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    ...paginationShape,
  })
  .strict();

export const createUserSchema = z
  .object({
    email: emailField,
    displayName: displayNameField,
    password: passwordField,
    organizationId: organizationIdField,
    status: entityStatusSchema.default('enabled'),
    roleIds: roleIdsField,
  })
  .strict();

// PATCH 语义：只提交需要变更的字段
export const updateUserSchema = z
  .object({
    displayName: displayNameField.optional(),
    organizationId: organizationIdField,
    status: entityStatusSchema.optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.displayName !== undefined ||
      value.organizationId !== undefined ||
      value.status !== undefined,
    { message: '至少提交一个需要修改的字段' },
  );

export const updateUserStatusSchema = z
  .object({
    status: entityStatusSchema,
  })
  .strict();

export const assignRolesSchema = z
  .object({
    roleIds: roleIdsField,
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    password: passwordField,
    confirmPassword: passwordField,
    operatorPassword: passwordField,
  })
  .strict()
  .refine((value) => value.password === value.confirmPassword, {
    message: '两次输入的新密码不一致',
    path: ['confirmPassword'],
  });

export const userIdParamSchema = idParamSchema;
