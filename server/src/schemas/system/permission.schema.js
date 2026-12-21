import { z } from 'zod';
import {
  BASE_SCOPES,
  DEFAULT_DIMENSION_POLICIES,
  DIMENSION_OPERATORS,
  SELECTION_MODES,
} from '../../models/role-permission.constants.js';

export const listDimensionsQuerySchema = z
  .object({
    keyword: z.string().trim().max(50).optional(),
  })
  .strict();

export const listDimensionValuesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce
      .number()
      .int()
      .refine((value) => [5, 10, 20].includes(value), '每页条数只支持 5 / 10 / 20')
      .default(5),
  })
  .strict();

export const dimensionCodeParamSchema = z
  .object({
    dimensionCode: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[a-z][a-z0-9_]*$/, '维度编码格式不正确'),
  })
  .strict();

const fieldGrantSchema = z
  .object({
    menuCode: z.string().trim().min(1).max(100),
    fieldCode: z.string().trim().min(1).max(100),
    canView: z.boolean().default(false),
    canMask: z.boolean().default(false),
    canEdit: z.boolean().default(false),
    canExport: z.boolean().default(false),
  })
  .strict();

const dimensionRuleSchema = z
  .object({
    dimensionCode: z.string().trim().min(1).max(100),
    operator: z.enum(DIMENSION_OPERATORS),
    selection: z
      .object({
        mode: z.enum(SELECTION_MODES),
        valueCodes: z.array(z.string().trim().min(1).max(100)).max(200).default([]),
      })
      .strict(),
  })
  .strict();

export const saveRolePermissionConfigSchema = z
  .object({
    expectedVersion: z.coerce.number().int().min(0),
    functionPermissions: z.array(z.string().trim().min(1).max(100)).max(200).default([]),
    fieldPermissions: z.array(fieldGrantSchema).max(300).default([]),
    dataScope: z
      .object({
        baseScope: z.enum(BASE_SCOPES),
        defaultDimensionPolicy: z.enum(DEFAULT_DIMENSION_POLICIES),
        dimensions: z.array(dimensionRuleSchema).max(30).default([]),
      })
      .strict(),
  })
  .strict();
