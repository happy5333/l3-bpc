import type { DimensionRule, FieldGrant } from '@/types/system';

/**
 * 字段权限联动（L3-BPC-SPEC-005 §8）：
 * 1. 未勾选「查看」时，脱敏 / 编辑 / 导出全部失效
 * 2. 「脱敏」与「编辑」互斥
 * 3. 四项全为 false 时视为未配置，返回 null
 */
export function normalizeFieldGrant(grant: FieldGrant): FieldGrant | null {
  const next: FieldGrant = { ...grant };

  if (!next.canView) {
    next.canMask = false;
    next.canEdit = false;
    next.canExport = false;
  }

  if (next.canMask && next.canEdit) {
    next.canEdit = false;
  }

  if (!next.canView && !next.canMask && !next.canEdit && !next.canExport) {
    return null;
  }

  return next;
}

/** 维度规则是否可提交：explicit / all_except 至少选择一个值，all 必须为空 */
export function isDimensionRuleComplete(rule: DimensionRule): boolean {
  if (rule.selection.mode === 'all') return rule.selection.valueCodes.length === 0;

  return rule.selection.valueCodes.length > 0;
}

/** 稳定序列化配置，用于「无改动」判定与 changed=false 短路 */
export function serializeConfig(input: {
  functionPermissions: string[];
  fieldPermissions: FieldGrant[];
  baseScope: string;
  defaultDimensionPolicy: string;
  dimensions: DimensionRule[];
}): string {
  const functions = [...input.functionPermissions].sort();
  const fields = input.fieldPermissions
    .map((item) => ({
      menuCode: item.menuCode,
      fieldCode: item.fieldCode,
      canView: item.canView,
      canMask: item.canMask,
      canEdit: item.canEdit,
      canExport: item.canExport,
    }))
    .sort((a, b) => `${a.menuCode}.${a.fieldCode}`.localeCompare(`${b.menuCode}.${b.fieldCode}`));
  const rules = input.dimensions
    .map((rule) => ({
      dimensionCode: rule.dimensionCode,
      operator: rule.operator,
      selection: { mode: rule.selection.mode, valueCodes: [...rule.selection.valueCodes].sort() },
    }))
    .sort((a, b) => a.dimensionCode.localeCompare(b.dimensionCode));

  return JSON.stringify({
    functions,
    fields,
    baseScope: input.baseScope,
    defaultDimensionPolicy: input.defaultDimensionPolicy,
    rules,
  });
}
