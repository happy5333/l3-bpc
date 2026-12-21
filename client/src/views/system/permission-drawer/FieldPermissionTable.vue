<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import SquareCheckbox from './SquareCheckbox.vue';
import type { CatalogField, CatalogMenu, FieldGrant } from '@/types/system';

type FieldFlag = 'canView' | 'canMask' | 'canEdit' | 'canExport';

const props = defineProps<{
  menu: CatalogMenu | null;
  grants: FieldGrant[];
  disabledRefs: string[];
}>();

const emit = defineEmits<{
  (e: 'toggle', fieldCode: string, flag: FieldFlag, value: boolean): void;
  (e: 'toggle-column', flag: FieldFlag, fieldCodes: string[], value: boolean): void;
}>();

const { t } = useI18n();
const keyword = ref('');
const filter = ref<'all' | 'granted' | 'none'>('all');

const filterOptions = [
  { value: 'all', labelKey: 'system.drawer.filterAll' },
  { value: 'granted', labelKey: 'system.drawer.filterGranted' },
  { value: 'none', labelKey: 'system.drawer.filterNone' },
] as const;

const columns: { flag: FieldFlag; labelKey: string }[] = [
  { flag: 'canView', labelKey: 'system.drawer.view' },
  { flag: 'canMask', labelKey: 'system.drawer.mask' },
  { flag: 'canEdit', labelKey: 'system.drawer.edit' },
  { flag: 'canExport', labelKey: 'system.drawer.export' },
];

const fields = computed<CatalogField[]>(() => props.menu?.fields ?? []);

function grantOf(fieldCode: string): FieldGrant | undefined {
  const menuCode = props.menu?.code;
  return props.grants.find((item) => item.menuCode === menuCode && item.fieldCode === fieldCode);
}

function fieldKey(fieldCode: string): string {
  return `${props.menu?.code}.${fieldCode}`;
}

function isGranted(fieldCode: string): boolean {
  const grant = grantOf(fieldCode);
  return Boolean(grant && (grant.canView || grant.canMask || grant.canEdit || grant.canExport));
}

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase();

  return fields.value.filter((field) => {
    const granted = isGranted(field.code);

    if (kw && !t(field.nameKey).toLowerCase().includes(kw) && !field.code.includes(kw)) return false;
    if (filter.value === 'granted' && !granted) return false;
    if (filter.value === 'none' && granted) return false;

    return true;
  });
});

const grantedCount = computed(() => fields.value.filter((field) => isGranted(field.code)).length);

function columnState(flag: FieldFlag): { checked: boolean; indeterminate: boolean } {
  const rows = filtered.value.filter((field) => !props.disabledRefs.includes(fieldKey(field.code)));
  const values = rows.map((field) => Boolean(grantOf(field.code)?.[flag]));
  const checked = values.length > 0 && values.every(Boolean);

  return { checked, indeterminate: values.some(Boolean) && !checked };
}

function onColumnToggle(flag: FieldFlag, value: boolean) {
  const codes = filtered.value
    .filter((field) => !props.disabledRefs.includes(fieldKey(field.code)))
    .map((field) => field.code);

  emit('toggle-column', flag, codes, value);
}

function setFilter(value: 'all' | 'granted' | 'none') {
  filter.value = value;
}
</script>

<template>
  <div class="field-panel">
    <div class="panel-toolbar">
      <div class="panel-toolbar__left">
        <input v-model="keyword" class="sys-input sys-input--search" :placeholder="t('system.drawer.searchField')" />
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
      <span class="stat">{{ t('system.drawer.funcStat', { a: grantedCount, b: fields.length }) }}</span>
    </div>

    <p v-if="fields.length === 0" class="sys-empty">{{ t('system.drawer.noFields') }}</p>
    <table v-else class="sys-table field-table">
      <thead>
        <tr>
          <th>{{ t('system.drawer.fieldName') }}</th>
          <th v-for="column in columns" :key="column.flag" class="col-check">
            <span class="th-cell">
              <SquareCheckbox
                :model-value="columnState(column.flag).checked"
                :indeterminate="columnState(column.flag).indeterminate"
                :aria-label="t(column.labelKey)"
                @update:model-value="(value) => onColumnToggle(column.flag, value)"
              />
              <span>{{ t(column.labelKey) }}</span>
            </span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="field in filtered" :key="field.code">
          <td>
            {{ t(field.nameKey) }}
            <span class="code">{{ field.code }}</span>
            <span v-if="disabledRefs.includes(fieldKey(field.code))" class="sys-tag sys-tag--info disabled-tag">
              {{ t('system.common.disabled') }}
            </span>
          </td>
          <td v-for="column in columns" :key="column.flag" class="col-check">
            <SquareCheckbox
              :model-value="Boolean(grantOf(field.code)?.[column.flag])"
              :disabled="disabledRefs.includes(fieldKey(field.code))"
              @update:model-value="(value) => emit('toggle', field.code, column.flag, value)"
            />
          </td>
        </tr>
      </tbody>
    </table>

    <p class="hint">{{ t('system.drawer.fieldRuleHint') }}</p>
  </div>
</template>

<style scoped>
.field-panel {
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
  width: 96px;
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

.hint {
  margin: 10px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-secondary);
}
</style>
