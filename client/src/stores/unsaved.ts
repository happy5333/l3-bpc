import { computed, ref } from 'vue';
import { defineStore } from 'pinia';

/**
 * 跨组件「未保存修改」追踪。按 tabKey 记录哪些页签存在未保存的表单/配置修改，
 * 用于退出登录 / 关闭页签时的二次确认。
 */
export const useUnsavedStore = defineStore('unsaved', () => {
  const dirtyKeys = ref<Set<string>>(new Set());

  const hasAnyDirty = computed(() => dirtyKeys.value.size > 0);
  const count = computed(() => dirtyKeys.value.size);

  function markDirty(tabKey: string): void {
    if (!tabKey) return;
    const next = new Set(dirtyKeys.value);
    next.add(tabKey);
    dirtyKeys.value = next;
  }

  function clearDirty(tabKey: string): void {
    if (!tabKey) return;
    if (!dirtyKeys.value.has(tabKey)) return;
    const next = new Set(dirtyKeys.value);
    next.delete(tabKey);
    dirtyKeys.value = next;
  }

  function reset(): void {
    dirtyKeys.value = new Set();
  }

  return { dirtyKeys, hasAnyDirty, count, markDirty, clearDirty, reset };
});
