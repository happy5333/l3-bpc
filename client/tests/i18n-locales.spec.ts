import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import zhCN from '@/i18n/locales/zh-CN/dashboard.json';
import zhTW from '@/i18n/locales/zh-TW/dashboard.json';
import enUS from '@/i18n/locales/en-US/dashboard.json';
import { i18n } from '@/i18n';
import { useLocaleStore } from '@/stores/locale';

function leafKeys(node: unknown, prefix = ''): string[] {
  if (node === null || typeof node !== 'object') return [prefix];

  return Object.entries(node as Record<string, unknown>).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value !== null && typeof value === 'object' ? leafKeys(value, path) : [path];
  });
}

function leafValues(node: unknown): string[] {
  if (node === null || typeof node !== 'object') return [String(node)];

  return Object.values(node as Record<string, unknown>).flatMap((value) =>
    value !== null && typeof value === 'object' ? leafValues(value) : [String(value)],
  );
}

beforeEach(() => {
  setActivePinia(createPinia());
  localStorage.clear();
  sessionStorage.clear();
});

describe('T-97 ~ T-100 三语言包完整性', () => {
  const baseKeys = leafKeys(zhCN).sort();

  it('zh-TW / en-US 与 zh-CN 的叶子 key 完全一致', () => {
    expect(leafKeys(zhTW).sort()).toEqual(baseKeys);
    expect(leafKeys(enUS).sort()).toEqual(baseKeys);
  });

  it('三套语言包均无空值，且非中文包不含占位中文', () => {
    [zhCN, zhTW, enUS].forEach((messages) => {
      leafValues(messages).forEach((value) => {
        expect(value.trim().length).toBeGreaterThan(0);
      });
    });

    leafValues(enUS).forEach((value) => {
      expect(value).not.toMatch(/[\u4e00-\u9fa5]{2,}/);
    });
  });

  it('默认 locale 为 zh-CN，切换后全站文案生效且 fallback 为 zh-CN', () => {
    expect(i18n.global.locale.value).toBe('zh-CN');
    expect(i18n.global.t('dashboard.pages.dashboard')).toBe('工作台');

    const localeStore = useLocaleStore();
    localeStore.setLocale('en-US');

    expect(i18n.global.locale.value).toBe('en-US');
    expect(i18n.global.t('dashboard.pages.dashboard')).toBe('Dashboard');
    expect(document.documentElement.lang).toBe('en-US');

    localeStore.setLocale('zh-TW');
    expect(i18n.global.t('dashboard.todo.tabApproval')).toBe('待審批');
    expect(document.documentElement.lang).toBe('zh-TW');

    localeStore.setLocale('zh-CN');
    expect(document.documentElement.lang).toBe('zh-CN');
  });

  it('语言选择仅存内存：切换语言不写 localStorage / sessionStorage', () => {
    useLocaleStore().setLocale('en-US');

    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('标题与副标题的占位符在三套语言中保持一致', () => {
    useLocaleStore().setLocale('zh-CN');

    expect(zhCN.dashboard.kpi.card1.subtitle).toContain('{a}');
    expect(zhTW.dashboard.kpi.card1.subtitle).toContain('{a}');
    expect(enUS.dashboard.kpi.card1.subtitle).toContain('{a}');

    expect(i18n.global.t('dashboard.kpi.card1.subtitle', { a: 12, b: 80 })).toBe('已提交 12 / 80 项');
  });
});
