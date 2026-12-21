import { describe, expect, it } from 'vitest';
import {
  validateCode,
  validateDate,
  validateDateRange,
  validateEmail,
  validatePassword,
  validateRequiredText,
} from '@/utils/form-validation';

describe('编码规则（角色 / 组织 / 预算周期共用）', () => {
  it('接受字母或数字开头、含下划线与连字符的编码，大小写均可', () => {
    expect(validateCode('hq')).toBe(true);
    expect(validateCode('hq_finance')).toBe(true);
    expect(validateCode('fy2030')).toBe(true);
    expect(validateCode('1st_org')).toBe(true);
    expect(validateCode('budget-viewer')).toBe(true);
    expect(validateCode('a1')).toBe(true);
    // 大写字母开头与全大写均合法
    expect(validateCode('TEST1')).toBe(true);
    expect(validateCode('BudgetViewer')).toBe(true);
    expect(validateCode('A1')).toBe(true);
    // 前后空格自动 trim
    expect(validateCode('  viewer  ')).toBe(true);
  });

  it('拒绝非法首字符、非法字符、过短与过长编码', () => {
    expect(validateCode('_viewer')).toBe(false);
    expect(validateCode('-viewer')).toBe(false);
    expect(validateCode('view er')).toBe(false);
    expect(validateCode('viewer!')).toBe(false);
    expect(validateCode('视图')).toBe(false);
    expect(validateCode('a')).toBe(false);
    expect(validateCode('a'.repeat(51))).toBe(false);
    expect(validateCode('')).toBe(false);
  });
});

describe('名称校验', () => {
  it('非空且不超过上限时通过', () => {
    expect(validateRequiredText('预算管理员', 100)).toBe(true);
    expect(validateRequiredText('  x  ', 100)).toBe(true);
    expect(validateRequiredText('a'.repeat(100), 100)).toBe(true);
  });

  it('空值或超长时拒绝', () => {
    expect(validateRequiredText('   ', 100)).toBe(false);
    expect(validateRequiredText('a'.repeat(101), 100)).toBe(false);
  });
});

describe('邮箱校验', () => {
  it('接受常见邮箱', () => {
    expect(validateEmail('admin@example.com')).toBe(true);
    expect(validateEmail('  a.b+tag@sub.example.cn  ')).toBe(true);
  });

  it('拒绝缺 @ 或域名、超长邮箱', () => {
    expect(validateEmail('admin')).toBe(false);
    expect(validateEmail('admin@')).toBe(false);
    expect(validateEmail('admin@example')).toBe(false);
    expect(validateEmail('')).toBe(false);
    expect(validateEmail(`${'a'.repeat(320)}@example.com`)).toBe(false);
  });
});

describe('密码校验', () => {
  it('8–64 位且同时含字母与数字时通过', () => {
    expect(validatePassword('Admin@12345')).toBe(true);
    expect(validatePassword('a1234567')).toBe(true);
    expect(validatePassword(`a1${'x'.repeat(62)}`)).toBe(true);
  });

  it('过短、过长、纯字母或纯数字时拒绝', () => {
    expect(validatePassword('a1b2c3')).toBe(false);
    expect(validatePassword('abcdefgh')).toBe(false);
    expect(validatePassword('12345678')).toBe(false);
    expect(validatePassword(`a1${'x'.repeat(63)}`)).toBe(false);
  });
});

describe('日期与起止区间', () => {
  it('接受 YYYY-MM-DD，拒绝其他格式', () => {
    expect(validateDate('2030-01-01')).toBe(true);
    expect(validateDate('2030-1-1')).toBe(false);
    expect(validateDate('2030/01/01')).toBe(false);
    expect(validateDate('')).toBe(false);
  });

  it('开始日期不晚于结束日期才通过', () => {
    expect(validateDateRange('2030-01-01', '2030-12-31')).toBe(true);
    expect(validateDateRange('2030-01-01', '2030-01-01')).toBe(true);
    expect(validateDateRange('2030-12-31', '2030-01-01')).toBe(false);
    expect(validateDateRange('2030-01-01', '')).toBe(false);
  });
});
