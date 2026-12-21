import { computed, ref } from 'vue';
import { defineStore } from 'pinia';

export interface AppTab {
  /** 页签唯一标识，与路由 meta.tabKey 一致 */
  key: string;
  path: string;
  titleKey: string;
  closable: boolean;
}

const HOME_TAB: AppTab = {
  key: 'dashboard',
  path: '/dashboard',
  titleKey: 'dashboard.pages.dashboard',
  closable: false,
};

/**
 * 应用级多页签（一个页签 = 一个页面），由路由驱动增删，仅存内存。
 */
export const useAppTabsStore = defineStore('appTabs', () => {
  const tabs = ref<AppTab[]>([{ ...HOME_TAB }]);
  const activeKey = ref<string>(HOME_TAB.key);

  const homeTab = computed(() => tabs.value[0]);

  function findIndex(key: string): number {
    return tabs.value.findIndex((tab) => tab.key === key);
  }

  /** 路由变化时同步页签集合与激活项 */
  function syncFromRoute(tab: AppTab): void {
    activeKey.value = tab.key;
    if (findIndex(tab.key) === -1) {
      tabs.value.push({ ...tab });
    }
  }

  /**
   * 关闭页签。若关闭的是激活页签，返回需要跳转的相邻页签路径；否则返回 null。
   */
  function closeTab(key: string): string | null {
    const idx = findIndex(key);
    if (idx === -1) return null;

    const target = tabs.value[idx];
    if (!target.closable) return null;

    const wasActive = activeKey.value === key;
    tabs.value.splice(idx, 1);

    if (!wasActive) return null;

    const next = tabs.value[Math.min(idx, tabs.value.length - 1)];
    activeKey.value = next.key;

    return next.path;
  }

  function reset(): void {
    tabs.value = [{ ...HOME_TAB }];
    activeKey.value = HOME_TAB.key;
  }

  return { tabs, activeKey, homeTab, syncFromRoute, closeTab, reset };
});
