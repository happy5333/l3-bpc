<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import AppIcon from '@/components/AppIcon.vue';
import SkeletonBlock from './SkeletonBlock.vue';
import ErrorRetry from './ErrorRetry.vue';
import { useDashboardStore } from '@/stores/dashboard';
import type { TodoItem, TodoType } from '@/stores/dashboard/types';

const { t } = useI18n();
const router = useRouter();
const dashboard = useDashboardStore();

type FilterKey = TodoType | 'all';

const filter = ref<FilterKey>('all');

const FILTERS: { key: FilterKey; labelKey: string }[] = [
  { key: 'all', labelKey: 'dashboard.todo.tabAll' },
  { key: 'approval', labelKey: 'dashboard.todo.tabApproval' },
  { key: 'submit', labelKey: 'dashboard.todo.tabSubmit' },
  { key: 'returned', labelKey: 'dashboard.todo.tabReturned' },
];

const visibleTodos = computed(() => dashboard.todosByType(filter.value));

const badgeMeta: Record<TodoType, { cls: string; labelKey: string; icon: 'alert' | 'undo' | 'upload'; tone: string }> = {
  approval: { cls: 'appr', labelKey: 'dashboard.todo.badge.approval', icon: 'alert', tone: 'warn' },
  returned: { cls: 'ret', labelKey: 'dashboard.todo.badge.returned', icon: 'undo', tone: 'ret' },
  submit: { cls: 'sub', labelKey: 'dashboard.todo.badge.submit', icon: 'upload', tone: 'sub' },
};

function badgeClass(item: TodoItem): string {
  return item.urgency ? 'urgent' : badgeMeta[item.type].cls;
}

function badgeLabelKey(item: TodoItem): string {
  return item.urgency ? 'dashboard.todo.badge.urgent' : badgeMeta[item.type].labelKey;
}

function iconName(item: TodoItem): 'alert' | 'undo' | 'upload' {
  return badgeMeta[item.type].icon;
}

function iconTone(item: TodoItem): string {
  return badgeMeta[item.type].tone;
}

function openTodo(item: TodoItem): void {
  router.push(item.targetRoute);
}
</script>

<template>
  <section class="card">
    <div class="card-title-row">
      <div class="card-title">{{ t('dashboard.todo.title') }}</div>
      <span class="card-link" role="button" tabindex="0" @click="router.push('/placeholder/todo-center')">
        {{ t('dashboard.todo.viewAll') }}
      </span>
    </div>

    <div class="todo-tabs">
      <button
        v-for="item in FILTERS"
        :key="item.key"
        type="button"
        class="todo-tab"
        :class="{ active: filter === item.key }"
        @click="filter = item.key"
      >
        {{ t(item.labelKey) }}<span class="count">{{ dashboard.todoCounts[item.key] }}</span>
      </button>
    </div>

    <div v-if="dashboard.isLoading" class="todo-skeleton">
      <div v-for="n in 4" :key="n" class="todo-skeleton-row">
        <SkeletonBlock height="30px" width="30px" radius="8px" />
        <div class="todo-skeleton-text">
          <SkeletonBlock width="70%" />
          <SkeletonBlock width="45%" height="12px" />
        </div>
      </div>
    </div>

    <ErrorRetry v-else-if="dashboard.isError" :message="dashboard.errorMessage" @retry="dashboard.retry()" />

    <div v-else-if="visibleTodos.length === 0" class="todo-empty">
      <div class="todo-empty-icon"><AppIcon name="checkCircle" /></div>
      <div class="todo-empty-text">{{ t('dashboard.todo.emptyTitle') }}</div>
      <button class="btn" type="button" @click="router.push('/placeholder/budget')">
        {{ t('dashboard.todo.emptyAction') }}
      </button>
    </div>

    <div v-else>
      <div
        v-for="item in visibleTodos"
        :key="item.id"
        class="todo-item"
        :class="{ urgent: item.urgency }"
        @click="openTodo(item)"
      >
        <span class="todo-icon" :class="iconTone(item)"><AppIcon :name="iconName(item)" /></span>
        <div class="todo-body">
          <div class="todo-title">
            <span class="badge" :class="badgeClass(item)">{{ t(badgeLabelKey(item)) }}</span>
            <span>{{ t(item.titleKey) }}</span>
          </div>
          <div class="todo-meta">
            {{ t(item.departmentKey) }}<span class="dot">·</span>{{ t(item.timeKey) }}
          </div>
        </div>
        <span class="todo-arrow"><AppIcon name="chevronRight" /></span>
      </div>
    </div>
  </section>
</template>
