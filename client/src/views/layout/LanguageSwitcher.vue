<script setup lang="ts">
import { useLocaleStore } from '@/stores/locale';
import type { AppLocale } from '@/i18n';

const localeStore = useLocaleStore();

function onChange(event: Event): void {
  localeStore.setLocale((event.target as HTMLSelectElement).value as AppLocale);
}
</script>

<template>
  <select
    class="lang-select"
    :value="localeStore.locale"
    :aria-label="$t('app.language.label')"
    :title="$t('app.language.label')"
    @change="onChange"
  >
    <option v-for="option in localeStore.options" :key="option.value" :value="option.value">
      {{ option.label }}
    </option>
  </select>
</template>
