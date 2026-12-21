import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useAppTabsStore } from '@/stores/app-tabs';

function openTab(key: string, path: string, titleKey: string): void {
  useAppTabsStore().syncFromRoute({ key, path, titleKey, closable: true });
}

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('T-90 ~ T-96 应用级多页签', () => {
  it('初始仅「工作台」一个页签且不可关闭', () => {
    const tabs = useAppTabsStore();

    expect(tabs.tabs).toHaveLength(1);
    expect(tabs.tabs[0]).toMatchObject({ key: 'dashboard', closable: false });
    expect(tabs.activeKey).toBe('dashboard');
  });

  it('点击菜单新增页签并激活；重复点击不重复创建', () => {
    const tabs = useAppTabsStore();

    openTab('budget', '/placeholder/budget', 'dashboard.pages.budget');
    openTab('approval', '/placeholder/approval-center', 'dashboard.pages.approval');

    expect(tabs.tabs.map((tab) => tab.key)).toEqual(['dashboard', 'budget', 'approval']);
    expect(tabs.activeKey).toBe('approval');

    openTab('budget', '/placeholder/budget', 'dashboard.pages.budget');

    expect(tabs.tabs).toHaveLength(3);
    expect(tabs.activeKey).toBe('budget');
  });

  it('关闭激活页签后返回右侧相邻页签路径；无右侧则回到左侧最后一个', () => {
    const tabs = useAppTabsStore();
    openTab('budget', '/placeholder/budget', 'dashboard.pages.budget');
    openTab('approval', '/placeholder/approval-center', 'dashboard.pages.approval');

    // 激活 approval 并关闭：右侧无页签，回退到左侧 budget
    expect(tabs.closeTab('approval')).toBe('/placeholder/budget');
    expect(tabs.tabs.map((tab) => tab.key)).toEqual(['dashboard', 'budget']);
    expect(tabs.activeKey).toBe('budget');

    // 重新打开 approval 并激活 budget 后关闭 budget：右侧相邻是 approval
    openTab('approval', '/placeholder/approval-center', 'dashboard.pages.approval');
    openTab('budget', '/placeholder/budget', 'dashboard.pages.budget');

    expect(tabs.closeTab('budget')).toBe('/placeholder/approval-center');
    expect(tabs.activeKey).toBe('approval');
  });

  it('关闭非激活页签不改变当前激活项，也不触发跳转', () => {
    const tabs = useAppTabsStore();
    openTab('budget', '/placeholder/budget', 'dashboard.pages.budget');
    openTab('approval', '/placeholder/approval-center', 'dashboard.pages.approval');

    expect(tabs.closeTab('budget')).toBeNull();
    expect(tabs.activeKey).toBe('approval');
    expect(tabs.tabs.map((tab) => tab.key)).toEqual(['dashboard', 'approval']);
  });

  it('「工作台」页签不可关闭', () => {
    const tabs = useAppTabsStore();

    expect(tabs.closeTab('dashboard')).toBeNull();
    expect(tabs.tabs).toHaveLength(1);
  });

  it('关闭到仅剩工作台时其保持激活；reset() 恢复初始状态', () => {
    const tabs = useAppTabsStore();
    openTab('budget', '/placeholder/budget', 'dashboard.pages.budget');

    expect(tabs.closeTab('budget')).toBe('/dashboard');
    expect(tabs.activeKey).toBe('dashboard');
    expect(tabs.tabs).toHaveLength(1);

    openTab('approval', '/placeholder/approval-center', 'dashboard.pages.approval');
    tabs.reset();

    expect(tabs.tabs).toHaveLength(1);
    expect(tabs.activeKey).toBe('dashboard');
  });
});
