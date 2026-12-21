<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import AppIcon from '@/components/AppIcon.vue';
import { useDashboardStore } from '@/stores/dashboard';
import type { IconName } from '@/components/icons';

const { t } = useI18n();
const router = useRouter();
const dashboard = useDashboardStore();

/** 与原型一致的 6 宫格配色节奏 */
const TONES = ['', 'orange', 'green', 'purple', 'red', ''];

function tone(index: number): string {
  return TONES[index % TONES.length];
}

function iconOf(name: string): IconName {
  return name as IconName;
}
</script>

<template>
  <section class="card">
    <div class="card-title-row">
      <div class="card-title">{{ t('dashboard.quick.title') }}</div>
    </div>

    <div class="quick-grid">
      <div
        v-for="(item, index) in dashboard.quickActions"
        :key="item.id"
        class="quick-item"
        @click="router.push(item.targetRoute)"
      >
        <span class="quick-icon" :class="tone(index)"><AppIcon :name="iconOf(item.icon)" /></span>
        <div class="quick-title">{{ t(item.titleKey) }}</div>
        <div class="quick-desc">{{ t(item.descKey) }}</div>
      </div>
    </div>
  </section>
</template>
