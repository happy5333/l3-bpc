import { computed, ref, watch } from 'vue';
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

const STORAGE_KEY = 'bpc.appTabs';

interface PersistShape {
  tabs: AppTab[];
  activeKey: string;
}

function loadPersisted(): PersistShape | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as PersistShape;
    if (!Array.isArray(data?.tabs) || !data.activeKey) return null;
    // 首页不可关闭，强制位于首位
    const rest = data.tabs.filter((t) => t.key !== HOME_TAB.key);
    return { tabs: [{ ...HOME_TAB }, ...rest], activeKey: data.activeKey };
  } catch {
    return null;
  }
}

/**
 * 应用级多页签（一个页签 = 一个页面），由路由驱动增删。
 * 通过 sessionStorage 持久化：刷新页面保留所有页签与激活项；
 * 关闭浏览器标签页或退出登录（reset）时清空。
 */
export const useAppTabsStore = defineStore('appTabs', () => {
  const persisted = loadPersisted();
  const tabs = ref<AppTab[]>(persisted?.tabs ?? [{ ...HOME_TAB }]);
  const activeKey = ref<string>(persisted?.activeKey ?? HOME_TAB.key);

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
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  // 任何变更都写回 sessionStorage，刷新页面可恢复
  watch(
    [tabs, activeKey],
    () => {
      try {
        const payload: PersistShape = {
          tabs: tabs.value.map((t) => ({ ...t })),
          activeKey: activeKey.value,
        };
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // ignore
      }
    },
    { deep: true },
  );

  return { tabs, activeKey, homeTab, syncFromRoute, closeTab, reset };
});
