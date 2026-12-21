<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import KpiCard from './KpiCard.vue';
import TodoList from './TodoList.vue';
import QuickActions from './QuickActions.vue';
import RecentActivity from './RecentActivity.vue';
import BudgetProgressTab from './BudgetProgressTab.vue';
import SkeletonBlock from './SkeletonBlock.vue';
import ErrorRetry from './ErrorRetry.vue';
import { useDashboardStore } from '@/stores/dashboard';
import { formatCurrency } from '@/utils/format';

const { t } = useI18n();
const dashboard = useDashboardStore();

const periodLabel = computed(() =>
  dashboard.currentPeriod ? t(dashboard.currentPeriod.labelKey) : t('dashboard.kpi.card1.title'),
);

const progressPercentage = computed(() => dashboard.progress.percentage);

const card2SubtitleTone = computed(() => (dashboard.kpiCard2.value === 0 ? 'muted' : 'default'));

const amountText = computed(() => `¥${formatCurrency(dashboard.submittedTotal)}`);

const hasAlert = computed(() => dashboard.alertCount > 0);

function switchTab(tab: 'overview' | 'progress'): void {
  dashboard.setActiveTab(tab);
}
</script>

<template>
  <div>
    <div class="main-tabs">
      <button
        type="button"
        class="main-tab"
        :class="{ active: dashboard.activeTab === 'overview' }"
        @click="switchTab('overview')"
      >
        {{ t('dashboard.tabs.overview') }}
      </button>
      <button
        type="button"
        class="main-tab"
        :class="{ active: dashboard.activeTab === 'progress' }"
        @click="switchTab('progress')"
      >
        {{ t('dashboard.tabs.progress') }}
      </button>
    </div>

    <div v-show="dashboard.activeTab === 'overview'" id="panelOverview">
      <div v-if="dashboard.isLoading" class="kpi-row">
        <div v-for="n in 4" :key="n" class="kpi-card">
          <SkeletonBlock width="60%" height="16px" />
          <SkeletonBlock width="100%" height="24px" />
          <SkeletonBlock width="45%" height="12px" />
        </div>
      </div>

      <div v-else-if="dashboard.isError" class="card">
        <ErrorRetry :message="dashboard.errorMessage" @retry="dashboard.retry()" />
      </div>

      <template v-else>
        <div class="kpi-row">
          <KpiCard
            :title="periodLabel"
            :desc="t('dashboard.kpi.card1.desc')"
            :value="progressPercentage + '%'"
            :subtitle="t('dashboard.kpi.card1.subtitle', { a: dashboard.progress.submitted, b: dashboard.progress.total })"
            :progress="progressPercentage"
            progress-color="var(--primary)"
          />

          <KpiCard
            :title="t(dashboard.kpiCard2.titleKey)"
            :desc="t(dashboard.kpiCard2.descKey)"
            :value="String(dashboard.kpiCard2.value)"
            :subtitle="t(dashboard.kpiCard2.subtitleKey)"
            :sub-tone="card2SubtitleTone"
            accent
          />

          <KpiCard
            :title="t('dashboard.kpi.card3.title')"
            :desc="t('dashboard.kpi.card3.desc')"
            :value="amountText"
            :subtitle="t('dashboard.kpi.card3.subtitle')"
          />

          <KpiCard
            :title="t('dashboard.kpi.card4.title')"
            :desc="t('dashboard.kpi.card4.desc')"
            :value="String(dashboard.alertCount)"
            :subtitle="
              hasAlert
                ? t('dashboard.kpi.card4.subtitle', { n: dashboard.alertCount })
                : t('dashboard.kpi.card4.subtitleNone')
            "
            :accent="hasAlert"
            :num-tone="hasAlert ? 'accent' : 'default'"
            :sub-tone="hasAlert ? 'accent' : 'default'"
          />
        </div>

        <div class="two-col">
          <TodoList />

          <div class="right-col">
            <QuickActions />
            <RecentActivity />
          </div>
        </div>
      </template>
    </div>

    <div class="budget-panel" :class="{ active: dashboard.activeTab === 'progress' }" id="panelBudget">
      <BudgetProgressTab />
    </div>
  </div>
</template>
