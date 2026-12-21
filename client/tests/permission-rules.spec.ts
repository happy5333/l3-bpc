import { describe, expect, it } from 'vitest';
import {
  isDimensionRuleComplete,
  normalizeFieldGrant,
  serializeConfig,
} from '@/utils/permission-rules';
import type { FieldGrant } from '@/types/system';

const baseGrant: FieldGrant = {
  menuCode: 'system.users',
  fieldCode: 'phone',
  canView: false,
  canMask: false,
  canEdit: false,
  canExport: false,
};

describe('L3-BPC-SPEC-005 字段权限联动', () => {
  it('未勾选查看时，其余权限全部失效', () => {
    expect(normalizeFieldGrant({ ...baseGrant, canMask: true, canEdit: true, canExport: true })).toBeNull();
  });

  it('查看 + 脱敏 + 编辑同时勾选时，编辑被回收（互斥）', () => {
    const result = normalizeFieldGrant({ ...baseGrant, canView: true, canMask: true, canEdit: true });

    expect(result?.canMask).toBe(true);
    expect(result?.canEdit).toBe(false);
  });

  it('查看 + 导出保留导出能力', () => {
    const result = normalizeFieldGrant({ ...baseGrant, canView: true, canExport: true });

    expect(result).toMatchObject({ canView: true, canMask: false, canEdit: false, canExport: true });
  });
});

describe('L3-BPC-SPEC-005 维度规则校验', () => {
  it('全部模式不允许携带值', () => {
    expect(
      isDimensionRuleComplete({
        dimensionCode: 'region',
        operator: 'include',
        selection: { mode: 'all', valueCodes: [] },
      }),
    ).toBe(true);

    expect(
      isDimensionRuleComplete({
        dimensionCode: 'region',
        operator: 'include',
        selection: { mode: 'all', valueCodes: ['east'] },
      }),
    ).toBe(false);
  });

  it('指定值 / 排除指定值必须至少选择一个值', () => {
    const emptyExplicit = {
      dimensionCode: 'region',
      operator: 'exclude' as const,
      selection: { mode: 'explicit' as const, valueCodes: [] },
    };
    expect(isDimensionRuleComplete(emptyExplicit)).toBe(false);

    expect(
      isDimensionRuleComplete({ ...emptyExplicit, selection: { mode: 'explicit', valueCodes: ['east'] } }),
    ).toBe(true);
  });
});

describe('L3-BPC-SPEC-005 配置序列化与无改动判定', () => {
  const draft = {
    functionPermissions: ['user:update', 'user:read'],
    fieldPermissions: [
      { ...baseGrant, canView: true },
      { ...baseGrant, fieldCode: 'name', canView: true, canExport: true },
    ],
    baseScope: 'self',
    defaultDimensionPolicy: 'include',
    dimensions: [
      {
        dimensionCode: 'region',
        operator: 'include' as const,
        selection: { mode: 'explicit' as const, valueCodes: ['north', 'east'] },
      },
    ],
  };

  it('顺序变化不影响序列化结果', () => {
    const reordered = {
      ...draft,
      functionPermissions: ['user:read', 'user:update'],
      fieldPermissions: [...draft.fieldPermissions].reverse(),
      dimensions: [
        {
          ...draft.dimensions[0],
          selection: { mode: 'explicit' as const, valueCodes: ['east', 'north'] },
        },
      ],
    };

    expect(serializeConfig(reordered)).toBe(serializeConfig(draft));
  });

  it('任一授权变化都会改变序列化结果', () => {
    const changed = { ...draft, functionPermissions: ['user:read'] };

    expect(serializeConfig(changed)).not.toBe(serializeConfig(draft));
  });
});
