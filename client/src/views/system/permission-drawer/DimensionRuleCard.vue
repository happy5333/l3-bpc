<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import DimensionValuePicker from './DimensionValuePicker.vue';
import type { DimensionRule, DimensionSummary, SelectionMode } from '@/types/system';

const props = defineProps<{
  dimension: DimensionSummary;
  rule: DimensionRule | null;
  disabledValues: string[];
}>();

const emit = defineEmits<{
  (e: 'change', rule: DimensionRule): void;
  (e: 'remove'): void;
}>();

const { t } = useI18n();

const current = computed<DimensionRule>(
  () =>
    props.rule ?? {
      dimensionCode: props.dimension.code,
      operator: 'include',
      selection: { mode: 'all', valueCodes: [] },
    },
);

const operator = computed(() => current.value.operator);
const mode = computed(() => current.value.selection.mode);

function patch(next: Partial<DimensionRule> & { selection?: Partial<DimensionRule['selection']> }) {
  emit('change', {
    ...current.value,
    ...next,
    selection: { ...current.value.selection, ...(next.selection ?? {}) },
  });
}

function setOperator(value: 'include' | 'exclude') {
  if (value === 'exclude') {
    // 排除 + 全部 被后端拒绝，排除只允许指定值
    patch({ operator: value, selection: { mode: 'explicit', valueCodes: current.value.selection.valueCodes } });
  } else {
    patch({ operator: value });
  }
}

function setMode(value: SelectionMode) {
  patch({
    selection: {
      mode: value,
      valueCodes: value === 'all' ? [] : current.value.selection.valueCodes,
    },
  });
}

function setValues(codes: string[]) {
  patch({ selection: { mode: current.value.selection.mode, valueCodes: codes } });
}

const modeOptions = computed(() => {
  const options: { value: SelectionMode; labelKey: string }[] = [
    { value: 'explicit', labelKey: 'system.drawer.modeExplicit' },
  ];

  if (operator.value === 'include') {
    options.unshift({ value: 'all', labelKey: 'system.drawer.modeAll' });
    options.push({ value: 'all_except', labelKey: 'system.drawer.modeAllExcept' });
  }

  return options;
});

const showValues = computed(() => mode.value !== 'all');
</script>

<template>
  <div class="dim-rule">
    <div class="rule-row">
      <span class="rule-label">{{ t('system.drawer.operatorInclude') }} / {{ t('system.drawer.operatorExclude') }}</span>
      <label class="rule-option">
        <input
          type="radio"
          :checked="operator === 'include'"
          @change="setOperator('include')"
        />
        {{ t('system.drawer.operatorInclude') }}
      </label>
      <label class="rule-option">
        <input
          type="radio"
          :checked="operator === 'exclude'"
          @change="setOperator('exclude')"
        />
        {{ t('system.drawer.operatorExclude') }}
      </label>
    </div>

    <div class="rule-row">
      <span class="rule-label">{{ t('system.drawer.modeExplicit') }}</span>
      <label v-for="option in modeOptions" :key="option.value" class="rule-option">
        <input
          type="radio"
          :checked="mode === option.value"
          @change="setMode(option.value)"
        />
        {{ t(option.labelKey) }}
      </label>
    </div>

    <DimensionValuePicker
      v-if="showValues"
      :dimension-code="dimension.code"
      :selected="current.selection.valueCodes"
      :disabled-values="disabledValues"
      @update:selected="setValues"
    />

    <p v-if="showValues && current.selection.valueCodes.length === 0" class="rule-warning">
      {{ t('system.drawer.valueRequired') }}
    </p>
  </div>
</template>

<style scoped>
.dim-rule {
  padding: 4px 0 10px 26px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rule-row {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 13px;
  color: var(--text-regular);
}

.rule-label {
  width: 96px;
  color: var(--text-secondary);
  font-size: 12px;
}

.rule-option {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.rule-warning {
  margin: 0;
  font-size: 12px;
  color: var(--warning, #b8610f);
}
</style>
