/**
 * 字段脱敏。脱敏后的值不可还原，仅用于展示。
 * 规则：
 *   - null/undefined/'' → 原样返回
 *   - 长度 ≤ 4：返回 '*'.repeat(len)
 *   - 长度 > 4：保留首 2 + 尾 2，中间 '*'
 */
export function maskValue(value) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number') return '***';
  if (typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.length === 0 ? value : ['***'];
  if (typeof value === 'object') return '***';

  const s = String(value);
  if (s.length === 0) return s;
  if (s.length <= 4) return '*'.repeat(s.length);
  return s.slice(0, 2) + '*'.repeat(Math.max(2, s.length - 4)) + s.slice(-2);
}

/** camelCase ↔ snake_case 互转（与 permission_fields.code 对齐） */
export function toSnakeCase(name) {
  return name.replace(/([A-Z])/g, '_$1').toLowerCase();
}
