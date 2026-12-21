<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AppIcon from '@/components/AppIcon.vue';
import SkeletonBlock from './SkeletonBlock.vue';
import ErrorRetry from './ErrorRetry.vue';
import { useDashboardStore } from '@/stores/dashboard';
import { progressColor } from '@/utils/format';
import type { DepartmentStatus } from '@/stores/dashboard/types';

const { t } = useI18n();
const dashboard = useDashboardStore();

const STATUS_CLASS: Record<DepartmentStatus, string> = {
  normal: 'normal',
  complete: 'complete',
  low: 'low',
  overbudget: 'over',
};

const LEGEND: { status: DepartmentStatus; labelKey: string }[] = [
  { status: 'normal', labelKey: 'dashboard.progress.legend.normal' },
  { status: 'low', labelKey: 'dashboard.progress.legend.low' },
  { status: 'overbudget', labelKey: 'dashboard.progress.legend.over' },
  { status: 'complete', labelKey: 'dashboard.progress.legend.completed' },
];

function backToOverview(): void {
  dashboard.setActiveTab('overview');
}
</script>

<template>
  <section class="card">
    <div class="budget-header">
      <div>
        <div class="budget-title">{{ t('dashboard.progress.title') }}</div>
        <div class="budget-subtitle">{{ t('dashboard.progress.subtitle') }}</div>
      </div>
      <div class="budget-stats">
        <div class="budget-stat">
          <div class="budget-stat-num">{{ dashboard.departmentStats.completed }}</div>
          <div class="budget-stat-label">{{ t('dashboard.progress.stats.completed') }}</div>
        </div>
        <div class="budget-stat">
          <div class="budget-stat-num">{{ dashboard.departmentStats.low }}</div>
          <div class="budget-stat-label">{{ t('dashboard.progress.stats.low') }}</div>
        </div>
        <div class="budget-stat">
          <div class="budget-stat-num danger">{{ dashboard.departmentStats.over }}</div>
          <div class="budget-stat-label">{{ t('dashboard.progress.stats.over') }}</div>
        </div>
      </div>
    </div>

    <div v-if="dashboard.progressLoading">
      <div v-for="n in 5" :key="n" class="budget-skeleton-row">
        <SkeletonBlock width="120px" />
        <SkeletonBlock height="14px" />
        <SkeletonBlock width="60px" />
      </div>
    </div>

    <ErrorRetry
      v-else-if="dashboard.progressError"
      :message="dashboard.progressErrorMessage"
      @retry="dashboard.retryProgress()"
    />

    <div v-else-if="dashboard.progressEmpty" class="budget-empty">
      <AppIcon name="inbox" />
      <div class="budget-empty-text">{{ t('dashboard.progress.empty.title') }}</div>
      <button class="btn" type="button" @click="backToOverview">
        {{ t('dashboard.progress.empty.action') }}
      </button>
    </div>

    <template v-else>
      <table class="data-table">
        <thead>
          <tr>
            <th>{{ t('dashboard.progress.col.department') }}</th>
            <th>{{ t('dashboard.progress.col.progress') }}</th>
            <th>{{ t('dashboard.progress.col.count') }}</th>
            <th class="center">{{ t('dashboard.progress.col.status') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in dashboard.departmentProgress" :key="item.nameKey">
            <td class="dept-name">{{ t(item.nameKey) }}</td>
            <td>
              <div class="progress-cell">
                <div class="progress-track">
                  <div
                    class="progress-fill"
                    :style="{ width: item.progress + '%', background: progressColor(item.status) }"
                  />
                </div>
                <span class="progress-text">{{ item.progress }}%</span>
              </div>
            </td>
            <td class="count-text">{{ item.submitted }} / {{ item.total }}</td>
            <td class="status-cell">
              <span class="status-tag" :class="STATUS_CLASS[item.status]">
                {{ t('dashboard.progress.status.' + item.status) }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>

      <div class="budget-legend">
        <div v-for="item in LEGEND" :key="item.status" class="legend-item">
          <span class="legend-dot" :style="{ background: progressColor(item.status) }" />
          <span>{{ t(item.labelKey) }}</span>
        </div>
      </div>
    </template>
  </section>
</template>
