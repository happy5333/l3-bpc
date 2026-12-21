import { z } from 'zod';

export const idParamSchema = z
  .object({
    id: z.coerce.number().int().positive('ID 必须为正整数'),
  })
  .strict();

export const roleIdParamSchema = z
  .object({
    roleId: z.coerce.number().int().positive('角色ID必须为正整数'),
  })
  .strict();

export const paginationShape = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .refine((value) => [20, 50, 100].includes(value), '每页条数只支持 20 / 50 / 100')
    .default(20),
};

export const entityStatusSchema = z.enum(['enabled', 'disabled']);

export const PASSWORD_MESSAGE = '密码需为 8-64 位且包含字母和数字';

const withinBcryptLimit = (password) => Buffer.byteLength(password, 'utf8') <= 72;

export const passwordField = z
  .string({ required_error: '密码不能为空' })
  .min(8, PASSWORD_MESSAGE)
  .max(64, PASSWORD_MESSAGE)
  .regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, PASSWORD_MESSAGE)
  .refine(withinBcryptLimit, '密码 UTF-8 长度不能超过 72 字节');
