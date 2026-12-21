<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import SquareCheckbox from './SquareCheckbox.vue';
import { listDimensionValues } from '@/api/system/permission-config';
import type { DimensionValue } from '@/types/system';

const props = defineProps<{
  dimensionCode: string;
  selected: string[];
  disabledValues: string[];
}>();

const emit = defineEmits<{ (e: 'update:selected', value: string[]): void }>();

const { t } = useI18n();
const items = ref<DimensionValue[]>([]);
const page = ref(1);
const total = ref(0);
const pageSize = 5;
const loading = ref(false);

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)));

async function load() {
  loading.value = true;

  try {
    const result = await listDimensionValues(props.dimensionCode, { page: page.value, pageSize });
    items.value = result.items;
    total.value = result.total;
  } catch {
    items.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

function toggle(valueCode: string, checked: boolean) {
  const next = checked
    ? [...props.selected, valueCode]
    : props.selected.filter((code) => code !== valueCode);
  emit('update:selected', next);
}

function changePage(delta: number) {
  const next = page.value + delta;
  if (next < 1 || next > totalPages.value) return;
  page.value = next;
  load();
}

watch(
  () => props.dimensionCode,
  () => {
    page.value = 1;
    load();
  },
);

onMounted(load);
</script>

<template>
  <div class="value-picker">
    <p v-if="loading" class="value-empty">{{ t('system.common.loading') }}</p>
    <p v-else-if="items.length === 0" class="value-empty">{{ t('system.common.empty') }}</p>
    <div v-else class="value-list">
      <label v-for="item in items" :key="item.code" class="value-row">
        <SquareCheckbox
          :model-value="selected.includes(item.code)"
          :disabled="disabledValues.includes(item.code)"
          @update:model-value="(value) => toggle(item.code, value)"
        />
        <span class="value-label">{{ item.label }}</span>
        <span v-if="disabledValues.includes(item.code)" class="sys-tag sys-tag--info">
          {{ t('system.common.disabled') }}
        </span>
      </label>
    </div>

    <div v-if="total > pageSize" class="value-pager">
      <button type="button" class="sys-btn sys-btn--mini" :disabled="page <= 1" @click="changePage(-1)">
        {{ t('system.drawer.prev') }}
      </button>
      <span>{{ t('system.drawer.valuePage', { n: page }) }} / {{ totalPages }}</span>
      <button
        type="button"
        class="sys-btn sys-btn--mini"
        :disabled="page >= totalPages"
        @click="changePage(1)"
      >
        {{ t('system.drawer.next') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.value-picker {
  padding: 8px 0 4px 26px;
}

.value-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border-light);
  border-radius: 6px;
  overflow: hidden;
}

.value-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  font-size: 13px;
  color: var(--text-regular);
  cursor: pointer;
}

.value-row + .value-row {
  border-top: 1px solid var(--border-light);
}

.value-row:hover {
  background: #fafbfd;
}

.value-label {
  flex: 1;
}

.value-empty {
  padding: 10px 0;
  margin: 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.value-pager {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}
</style>
