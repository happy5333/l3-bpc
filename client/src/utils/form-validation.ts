/**
 * 系统管理表单的字段规则：前端用于「输入前常显规则 + 输入即时校验」。
 * 规则必须与后端 zod schema 保持一致（见 server/src/schemas/system/*.schema.js）。
 */

/** 编码类字段（角色 / 组织 / 预算周期）共用规则：2–50 位，字母或数字开头，大小写均可 */
export const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{1,49}$/;

/** 预算行项目编码：2–50 位字母、数字或短横线（与后端 zod regex 对齐） */
export const LINE_TEMPLATE_CODE_PATTERN = /^[A-Za-z0-9-]{2,50}$/;

export function validateLineTemplateCode(value: string): boolean {
  return LINE_TEMPLATE_CODE_PATTERN.test(value.trim());
}

/** 邮箱规则与后端 zod .email() 对齐，另加 320 位长度上限 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 密码：8–64 位，必须同时包含字母与数字 */
export function validatePassword(value: string): boolean {
  return value.length >= 8 && value.length <= 64 && /[A-Za-z]/.test(value) && /\d/.test(value);
}

export function validateCode(value: string): boolean {
  return CODE_PATTERN.test(value.trim());
}

export function validateRequiredText(value: string, maxLength: number): boolean {
  const text = value.trim();

  return text.length >= 1 && text.length <= maxLength;
}

export function validateEmail(value: string): boolean {
  const email = value.trim();

  return email.length > 0 && email.length <= 320 && EMAIL_PATTERN.test(email);
}

export function validateDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

/** 结束日期不能早于开始日期；两者都合法时才通过 */
export function validateDateRange(start: string, end: string): boolean {
  if (!validateDate(start) || !validateDate(end)) {
    return false;
  }

  return start <= end;
}
