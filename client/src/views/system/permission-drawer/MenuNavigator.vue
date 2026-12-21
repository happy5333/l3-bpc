<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { CatalogModule } from '@/types/system';

const props = defineProps<{
  modules: CatalogModule[];
  moduleCode: string;
  menuCode: string;
  grantedCodes: string[];
}>();

const emit = defineEmits<{
  (e: 'update:moduleCode', value: string): void;
  (e: 'update:menuCode', value: string): void;
}>();

const { t } = useI18n();

const currentModule = computed(() => props.modules.find((item) => item.code === props.moduleCode));

function grantedCount(actionCodes: string[]): number {
  return actionCodes.filter((code) => props.grantedCodes.includes(code)).length;
}

function onModuleChange(event: Event) {
  const code = (event.target as HTMLSelectElement).value;
  emit('update:moduleCode', code);
  const first = props.modules.find((item) => item.code === code)?.menus[0];
  emit('update:menuCode', first?.code ?? '');
}
</script>

<template>
  <aside class="perm-aside">
    <div class="aside-filter">
      <select class="sys-select module-select" :value="moduleCode" @change="onModuleChange">
        <option v-for="item in modules" :key="item.code" :value="item.code">
          {{ t(item.nameKey) }}
        </option>
      </select>
    </div>
    <div class="menu-list">
      <p v-if="!currentModule || currentModule.menus.length === 0" class="menu-empty">
        {{ t('system.drawer.noMenus') }}
      </p>
      <button
        v-for="menu in currentModule?.menus ?? []"
        :key="menu.code"
        type="button"
        class="menu-item"
        :class="{ active: menu.code === menuCode }"
        @click="emit('update:menuCode', menu.code)"
      >
        <span class="menu-name">{{ t(menu.nameKey) }}</span>
        <span class="menu-count">{{ grantedCount(menu.actions.map((a) => a.code)) }}/{{ menu.actions.length }}</span>
      </button>
    </div>
  </aside>
</template>

<style scoped>
.perm-aside {
  width: 200px;
  flex-shrink: 0;
  border-right: 1px solid var(--border-light);
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.aside-filter {
  padding: 12px;
  border-bottom: 1px solid var(--border-light);
}

.module-select {
  width: 100%;
}

.menu-list {
  padding: 8px;
  overflow: auto;
  flex: 1;
}

.menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-regular);
  font-size: 13px;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.menu-item:hover {
  background: #f5f7fa;
}

.menu-item.active {
  background: rgba(31, 58, 95, 0.08);
  color: var(--primary);
  font-weight: 600;
}

.menu-count {
  font-size: 12px;
  color: var(--text-secondary);
}

.menu-empty {
  padding: 12px;
  margin: 0;
  font-size: 12px;
  color: var(--text-secondary);
}
</style>
