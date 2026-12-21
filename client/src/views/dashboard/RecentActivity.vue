<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import AppIcon from '@/components/AppIcon.vue';
import SkeletonBlock from './SkeletonBlock.vue';
import ErrorRetry from './ErrorRetry.vue';
import { useDashboardStore } from '@/stores/dashboard';
import type { ActivityItem, ActivityType } from '@/stores/dashboard/types';
import type { IconName } from '@/components/icons';

const { t } = useI18n();
const router = useRouter();
const dashboard = useDashboardStore();

const ACTIVITY_META: Record<ActivityType, { icon: IconName; tone: string }> = {
  'approval-passed': { icon: 'check', tone: 'green' },
  'approval-rejected': { icon: 'alert', tone: 'red' },
  announcement: { icon: 'bell', tone: 'orange' },
  submitted: { icon: 'upload', tone: 'green' },
  'period-switch': { icon: 'refresh', tone: 'gray' },
};

function openAnnouncement(item: ActivityItem): void {
  router.push(`/placeholder/announcement/${item.announcementId ?? '1'}`);
}

function openAll(): void {
  router.push('/placeholder/announcement');
}
</script>

<template>
  <section class="card">
    <div class="card-title-row">
      <div class="card-title">{{ t('dashboard.activity.title') }}</div>
      <span class="card-link" role="button" tabindex="0" @click="openAll">
        {{ t('dashboard.activity.viewMore') }}
      </span>
    </div>

    <div v-if="dashboard.isLoading" class="activity-skeleton">
      <div v-for="n in 4" :key="n" class="activity-skeleton-row">
        <SkeletonBlock height="26px" width="26px" radius="50%" />
        <div class="todo-skeleton-text">
          <SkeletonBlock width="80%" />
          <SkeletonBlock width="35%" height="11px" />
        </div>
      </div>
    </div>

    <ErrorRetry v-else-if="dashboard.isError" :message="dashboard.errorMessage" @retry="dashboard.retry()" />

    <p v-else-if="dashboard.activities.length === 0" class="timeline-empty">
      {{ t('dashboard.activity.emptyTitle') }}
    </p>

    <ul v-else class="timeline">
      <li v-for="item in dashboard.activities" :key="item.id" class="timeline-item">
        <span class="timeline-icon" :class="ACTIVITY_META[item.type].tone">
          <AppIcon :name="ACTIVITY_META[item.type].icon" />
        </span>
        <div>
          <div class="timeline-content" :class="{ announcement: item.type === 'announcement' }">
            {{ t(item.titleKey) }}
            <a v-if="item.announcementId" href="#" @click.prevent="openAnnouncement(item)">
              {{ t('dashboard.activity.readMore') }}
            </a>
          </div>
          <div class="timeline-time">{{ t(item.timeKey) }}</div>
        </div>
      </li>
    </ul>
  </section>
</template>
