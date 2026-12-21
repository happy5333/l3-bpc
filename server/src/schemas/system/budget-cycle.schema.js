import { z } from 'zod';

const dateField = z
  .string({ required_error: '日期不能为空' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式必须为 YYYY-MM-DD');

const cycleCodeField = z
  .string({ required_error: '周期编码不能为空' })
  .trim()
  .min(2, '周期编码至少 2 个字符')
  .max(50, '周期编码不能超过 50 个字符')
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, '周期编码只能包含字母、数字、下划线和连字符');

const cycleNameField = z
  .string({ required_error: '周期名称不能为空' })
  .trim()
  .min(1, '周期名称不能为空')
  .max(100, '周期名称不能超过 100 个字符');

const periodRefine = (data) => data.startDate < data.endDate;
const PERIOD_MESSAGE = { message: '开始日期必须早于结束日期', path: ['endDate'] };

export const listCyclesQuerySchema = z
  .object({
    status: z.enum(['draft', 'open', 'locked', 'closed']).optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional(),
  })
  .strict();

export const createCycleSchema = z
  .object({
    code: cycleCodeField,
    name: cycleNameField,
    startDate: dateField,
    endDate: dateField,
  })
  .strict()
  .refine(periodRefine, PERIOD_MESSAGE);

export const updateCycleSchema = z
  .object({
    code: cycleCodeField.optional(),
    name: cycleNameField,
    startDate: dateField,
    endDate: dateField,
  })
  .strict()
  .refine(periodRefine, PERIOD_MESSAGE);

export const updateCycleStatusSchema = z
  .object({
    status: z.enum(['draft', 'open', 'locked', 'closed']),
  })
  .strict();

export const setCurrentCycleSchema = z
  .object({
    isCurrent: z.boolean(),
  })
  .strict();
