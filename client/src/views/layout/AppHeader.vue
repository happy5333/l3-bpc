<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import AppIcon from '@/components/AppIcon.vue';
import LanguageSwitcher from './LanguageSwitcher.vue';
import { useAuthStore } from '@/stores/auth';
import { useDashboardStore } from '@/stores/dashboard';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const dashboard = useDashboardStore();

const currentTitle = computed(() => {
  const key = route.meta.titleKey;
  return key ? t(key) : t('dashboard.pages.dashboard');
});

const userName = computed(() => auth.user?.email?.split('@')[0] ?? t('app.user.name'));
const avatarText = computed(() => userName.value.slice(0, 1).toUpperCase());

async function onPeriodChange(event: Event): Promise<void> {
  await dashboard.switchPeriod((event.target as HTMLSelectElement).value);
}
</script>

<template>
  <header class="app-header">
    <div class="header-left">
      <div class="logo">
        <AppIcon name="logo" />
        <span>BPC</span>
      </div>
      <div class="breadcrumb">
        <span>{{ t('app.breadcrumb.home') }}</span>
        <span class="sep">/</span>
        <span class="current">{{ currentTitle }}</span>
      </div>
    </div>

    <div class="header-right">
      <input
        class="global-search"
        type="search"
        :placeholder="t('app.search.placeholder')"
        :aria-label="t('app.search.placeholder')"
      />

      <select
        class="period-select"
        :value="dashboard.currentPeriodId"
        :aria-label="t('app.period.q1Budget')"
        @change="onPeriodChange"
      >
        <option v-for="period in dashboard.periods" :key="period.id" :value="period.id">
          {{ t(period.labelKey) }}
        </option>
      </select>

      <LanguageSwitcher />

      <div class="avatar-wrap" @click="router.push('/profile')">
        <div class="avatar">{{ avatarText }}</div>
        <span class="avatar-name">{{ userName }}</span>
      </div>
    </div>
  </header>
</template>
