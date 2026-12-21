<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import AppIcon from '@/components/AppIcon.vue';
import type { IconName } from '@/components/icons';

const { t } = useI18n();
const route = useRoute();

const title = computed(() => t(route.meta.titleKey ?? 'dashboard.pages.dashboard'));
const icon = computed<IconName>(() => (route.meta.iconKey as IconName) ?? 'grid');
</script>

<template>
  <div class="page-pane">
    <div class="placeholder-page">
      <AppIcon :name="icon" />
      <div class="placeholder-title">{{ title }}</div>
      <div class="placeholder-desc">{{ t('placeholder.desc') }}</div>
      <div class="placeholder-hint">{{ t('placeholder.hint') }}</div>
    </div>
  </div>
</template>
