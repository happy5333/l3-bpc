import { ref, watch } from 'vue';
import { defineStore } from 'pinia';

const STORAGE_KEY = 'bpc.sidebarExpanded';

function loadPersisted(): Record<string, boolean> {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const data = JSON.parse(raw);
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

/**
 * 左侧菜单分组展开状态。默认全部收起（只显示一级菜单）；
 * 当前激活路由所在分组由 AppSidebar 的 isExpanded fallback 自动展开。
 * 通过 sessionStorage 持久化：刷新页面保留展开状态；
 * 退出登录（reset）时清空，再次登录回到全收起。
 */
export const useSidebarStore = defineStore('sidebar', () => {
  const expanded = ref<Record<string, boolean>>(loadPersisted());

  function setExpanded(key: string, value: boolean): void {
    expanded.value[key] = value;
  }

  function reset(): void {
    expanded.value = {};
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  watch(
    expanded,
    (val) => {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(val));
      } catch {
        // ignore
      }
    },
    { deep: true },
  );

  return { expanded, setExpanded, reset };
});
