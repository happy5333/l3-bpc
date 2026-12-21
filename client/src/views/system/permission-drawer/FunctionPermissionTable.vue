<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import SquareCheckbox from './SquareCheckbox.vue';
import type { CatalogAction, CatalogMenu } from '@/types/system';

const props = defineProps<{
  menu: CatalogMenu | null;
  grantedCodes: string[];
  disabledCodes: string[];
}>();

const emit = defineEmits<{
  (e: 'toggle', code: string, checked: boolean): void;
  (e: 'toggle-all', codes: string[], checked: boolean): void;
}>();

const { t } = useI18n();
const keyword = ref('');
const filter = ref<'all' | 'granted' | 'none'>('all');

const actions = computed<CatalogAction[]>(() => props.menu?.actions ?? []);

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase();

  return actions.value.filter((action) => {
    const granted = props.grantedCodes.includes(action.code);

    if (kw && !t(action.nameKey).toLowerCase().includes(kw) && !action.code.includes(kw)) return false;
    if (filter.value === 'granted' && !granted) return false;
    if (filter.value === 'none' && granted) return false;

    return true;
  });
});

const selectableCodes = computed(() => filtered.value.map((action) => action.code));

const allChecked = computed(
  () => selectableCodes.value.length > 0 && selectableCodes.value.every((code) => props.grantedCodes.includes(code)),
);

const partial = computed(
  () => selectableCodes.value.some((code) => props.grantedCodes.includes(code)) && !allChecked.value,
);

const grantedCount = computed(
  () => actions.value.filter((action) => props.grantedCodes.includes(action.code)).length,
);

function isDisabled(code: string): boolean {
  return props.disabledCodes.includes(code);
}

function onHeaderToggle(value: boolean) {
  emit('toggle-all', selectableCodes.value, value);
}

function setFilter(value: 'all' | 'granted' | 'none') {
  filter.value = value;
}

const filterOptions = [
  { value: 'all', labelKey: 'system.drawer.filterAll' },
  { value: 'granted', labelKey: 'system.drawer.filterGranted' },
  { value: 'none', labelKey: 'system.drawer.filterNone' },
] as const;
</script>

<template>
  <div class="func-panel">
    <div class="panel-toolbar">
      <div class="panel-toolbar__left">
        <input v-model="keyword" class="sys-input sys-input--search" :placeholder="t('system.drawer.searchMenu')" />
        <div class="filter-group">
          <button
            v-for="item in filterOptions"
            :key="item.value"
            type="button"
            class="filter-btn"
            :class="{ active: filter === item.value }"
            @click="setFilter(item.value)"
          >
            {{ t(item.labelKey) }}
          </button>
        </div>
      </div>
      <span class="stat">{{ t('system.drawer.funcStat', { a: grantedCount, b: actions.length }) }}</span>
    </div>

    <p v-if="actions.length === 0" class="sys-empty">{{ t('system.drawer.noActions') }}</p>
    <table v-else class="sys-table">
      <thead>
        <tr>
          <th>{{ t('system.drawer.actionName') }}</th>
          <th class="col-check">
            <span class="th-cell">
              <SquareCheckbox
                :model-value="allChecked"
                :indeterminate="partial"
                :aria-label="t('system.drawer.grant')"
                @update:model-value="onHeaderToggle"
              />
              <span>{{ t('system.drawer.grant') }}</span>
            </span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="action in filtered" :key="action.code">
          <td>
            {{ t(action.nameKey) }}
            <span class="code">{{ action.code }}</span>
            <span v-if="isDisabled(action.code)" class="sys-tag sys-tag--info disabled-tag">
              {{ t('system.common.disabled') }}
            </span>
          </td>
          <td class="col-check">
            <SquareCheckbox
              :model-value="grantedCodes.includes(action.code)"
              :disabled="isDisabled(action.code)"
              @update:model-value="(value) => emit('toggle', action.code, value)"
            />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.func-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.panel-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 0;
}

.panel-toolbar__left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.filter-group {
  display: inline-flex;
  border: 1px solid var(--border);
  border-radius: 6px;
  overflow: hidden;
}

.filter-btn {
  height: 30px;
  padding: 0 12px;
  border: none;
  background: #fff;
  color: var(--text-regular);
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
}

.filter-btn + .filter-btn {
  border-left: 1px solid var(--border);
}

.filter-btn.active {
  background: rgba(31, 58, 95, 0.08);
  color: var(--primary);
  font-weight: 600;
}

.stat {
  font-size: 12px;
  color: var(--text-secondary);
}

.col-check {
  width: 120px;
  text-align: center;
}

.th-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.code {
  margin-left: 6px;
  font-size: 11px;
  color: var(--text-placeholder);
}

.disabled-tag {
  margin-left: 6px;
}
</style>
