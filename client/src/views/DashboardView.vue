<script setup lang="ts">
import { onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import DashboardTabs from './dashboard/DashboardTabs.vue';
import { useDashboardStore } from '@/stores/dashboard';
import type { UserRole } from '@/stores/dashboard/types';

const { t } = useI18n();
const dashboard = useDashboardStore();

onMounted(() => {
  // 首次进入工作台时加载 mock 数据（后续替换为真实 API 时沿用 fetchData 签名）
  if (dashboard.loadState === 'idle') {
    dashboard.fetchData(undefined, { simulateDelay: true });
  }
});

function setRole(role: UserRole): void {
  dashboard.setRoleOverride(role);
}
</script>

<template>
  <div class="page-pane">
    <div class="page-header">
      <div class="page-title">{{ t('dashboard.pages.dashboard') }}</div>

      <div class="role-toggle">
        <span class="role-label">{{ t('dashboard.role.demo') }}</span>
        <div class="role-group">
          <button
            type="button"
            class="role-btn"
            :class="{ active: dashboard.userRole === 'approver' }"
            @click="setRole('approver')"
          >
            {{ t('dashboard.role.approver') }}
          </button>
          <button
            type="button"
            class="role-btn"
            :class="{ active: dashboard.userRole === 'submitter' }"
            @click="setRole('submitter')"
          >
            {{ t('dashboard.role.submitter') }}
          </button>
        </div>
      </div>
    </div>

    <DashboardTabs />
  </div>
</template>
