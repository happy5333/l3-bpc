<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import SquareCheckbox from './SquareCheckbox.vue';
import DimensionRuleCard from './DimensionRuleCard.vue';
import type { BaseScope, DimensionPolicy, DimensionRule, DimensionSummary } from '@/types/system';

const props = defineProps<{
  baseScope: BaseScope;
  baseScopeLocked: boolean;
  defaultPolicy: DimensionPolicy;
  dimensions: DimensionSummary[];
  rules: DimensionRule[];
  disabledDimensionCodes: string[];
  disabledValueRefs: { dimensionCode: string; valueCode: string }[];
}>();

const emit = defineEmits<{
  (e: 'update:baseScope', value: BaseScope): void;
  (e: 'update:defaultPolicy', value: DimensionPolicy): void;
  (e: 'change', rule: DimensionRule): void;
  (e: 'remove', dimensionCode: string): void;
}>();

const { t } = useI18n();

const keyword = ref('');
const filter = ref<'all' | 'configured' | 'unconfigured'>('all');
const expanded = ref<string[]>([]);

const filterOptions = [
  { value: 'all', labelKey: 'system.drawer.filterAll' },
  { value: 'configured', labelKey: 'system.drawer.filterConfigured' },
  { value: 'unconfigured', labelKey: 'system.drawer.filterUnconfigured' },
] as const;

const baseScopeOptions: { value: BaseScope; labelKey: string }[] = [
  { value: 'self', labelKey: 'system.scope.self' },
  { value: 'org', labelKey: 'system.scope.org' },
  { value: 'subtree', labelKey: 'system.scope.subtree' },
  { value: 'all', labelKey: 'system.scope.all' },
];

function ruleOf(code: string): DimensionRule | null {
  return props.rules.find((rule) => rule.dimensionCode === code) ?? null;
}

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase();

  return props.dimensions.filter((dimension) => {
    const configured = Boolean(ruleOf(dimension.code));
    const text = `${t(dimension.nameKey)} ${dimension.code}`.toLowerCase();

    if (kw && !text.includes(kw)) return false;
    if (filter.value === 'configured' && !configured) return false;
    if (filter.value === 'unconfigured' && configured) return false;

    return true;
  });
});

const configuredCount = computed(
  () => props.dimensions.filter((dimension) => Boolean(ruleOf(dimension.code))).length,
);

function isExpanded(code: string): boolean {
  return expanded.value.includes(code);
}

function toggleExpand(code: string) {
  expanded.value = isExpanded(code)
    ? expanded.value.filter((item) => item !== code)
    : [...expanded.value, code];
}

function toggleRule(dimension: DimensionSummary, enabled: boolean) {
  if (props.disabledDimensionCodes.includes(dimension.code)) return;

  if (enabled) {
    emit('change', {
      dimensionCode: dimension.code,
      operator: 'include',
      selection: { mode: 'all', valueCodes: [] },
    });
    if (!isExpanded(dimension.code)) toggleExpand(dimension.code);
  } else {
    emit('remove', dimension.code);
  }
}

function disabledValuesOf(dimensionCode: string): string[] {
  return props.disabledValueRefs
    .filter((item) => item.dimensionCode === dimensionCode)
    .map((item) => item.valueCode);
}

function setFilter(value: 'all' | 'configured' | 'unconfigured') {
  filter.value = value;
}
</script>

<template>
  <div class="scope-panel">
    <section class="scope-block">
      <header class="scope-header">
        <h3>{{ t('system.drawer.baseScope') }}</h3>
        <p class="tip">{{ t('system.drawer.baseScopeTip') }}</p>
      </header>
      <div class="scope-radios">
        <label v-for="option in baseScopeOptions" :key="option.value" class="scope-radio">
          <input
            type="radio"
            name="base-scope"
            :value="option.value"
            :checked="baseScope === option.value"
            :disabled="baseScopeLocked"
            @change="emit('update:baseScope', option.value)"
          />
          {{ t(option.labelKey) }}
        </label>
      </div>
      <p v-if="baseScopeLocked" class="locked-hint">{{ t('system.drawer.baseScopeLocked') }}</p>
    </section>

    <section class="scope-block">
      <header class="scope-header scope-header--row">
        <div>
          <h3>{{ t('system.drawer.dimScope') }}</h3>
          <p class="tip">{{ t('system.drawer.dimScopeTip') }}</p>
        </div>
        <label class="default-policy">
          <span>{{ t('system.drawer.defaultInclude') }}</span>
          <select
            class="sys-select"
            :value="defaultPolicy"
            @change="emit('update:defaultPolicy', ($event.target as HTMLSelectElement).value as DimensionPolicy)"
          >
            <option value="include">{{ t('system.drawer.operatorInclude') }}</option>
            <option value="exclude">{{ t('system.drawer.operatorExclude') }}</option>
          </select>
        </label>
      </header>

      <div class="dim-toolbar">
        <input v-model="keyword" class="sys-input sys-input--search" :placeholder="t('system.drawer.searchDim')" />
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
        <span class="stat">
          {{ t('system.drawer.dimStats', { a: configuredCount, b: dimensions.length }) }}
        </span>
      </div>

      <p v-if="filtered.length === 0" class="sys-empty">{{ t('system.drawer.noDimensions') }}</p>
      <div v-else class="dim-list">
        <div v-for="dimension in filtered" :key="dimension.code" class="dim-item">
          <div class="dim-row">
            <SquareCheckbox
              :model-value="Boolean(ruleOf(dimension.code))"
              :disabled="disabledDimensionCodes.includes(dimension.code)"
              :aria-label="t(dimension.nameKey)"
              @update:model-value="(value) => toggleRule(dimension, value)"
            />
            <button type="button" class="dim-name" @click="toggleExpand(dimension.code)">
              {{ t(dimension.nameKey) }}
            </button>
            <span v-if="ruleOf(dimension.code)" class="sys-tag sys-tag--success">
              {{ t('system.drawer.configured') }}
            </span>
            <span v-else class="sys-tag sys-tag--info">{{ t('system.drawer.unconfigured') }}</span>
            <span v-if="disabledDimensionCodes.includes(dimension.code)" class="sys-tag sys-tag--info">
              {{ t('system.common.disabled') }}
            </span>
            <span class="dim-size">{{ dimension.valueCount }}</span>
            <button
              v-if="ruleOf(dimension.code)"
              type="button"
              class="sys-btn sys-btn--text dim-toggle"
              @click="toggleExpand(dimension.code)"
            >
              {{ isExpanded(dimension.code) ? t('system.drawer.collapse') : t('system.drawer.expand') }}
            </button>
          </div>

          <DimensionRuleCard
            v-if="ruleOf(dimension.code) && isExpanded(dimension.code)"
            :dimension="dimension"
            :rule="ruleOf(dimension.code)"
            :disabled-values="disabledValuesOf(dimension.code)"
            @change="(rule) => emit('change', rule)"
            @remove="emit('remove', dimension.code)"
          />
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.scope-panel {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 4px 0 12px;
}

.scope-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.scope-header h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.scope-header--row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.tip {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.scope-radios {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
}

.scope-radio {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--text-regular);
}

.locked-hint {
  margin: 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.default-policy {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.dim-toolbar {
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
  margin-left: auto;
  font-size: 12px;
  color: var(--text-secondary);
}

.dim-list {
  border: 1px solid var(--border-light);
  border-radius: 8px;
  overflow: hidden;
}

.dim-item + .dim-item {
  border-top: 1px solid var(--border-light);
}

.dim-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  font-size: 13px;
}

.dim-item:hover .dim-row {
  background: #fafbfd;
}

.dim-name {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 13px;
  color: var(--text);
  font-family: inherit;
  cursor: pointer;
}

.dim-size {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-secondary);
}

.dim-toggle {
  font-size: 12px;
}
</style>
