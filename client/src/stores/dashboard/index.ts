import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import mockJson from './mock/dashboard-data.json';
import type {
  ActivityItem,
  DashboardMockData,
  DashboardTabKey,
  DepartmentProgressItem,
  LoadState,
  PeriodDashboardData,
  TodoItem,
  TodoType,
  UserRole,
} from './types';
import { useAuthStore } from '@/stores/auth';

const mockData = mockJson as DashboardMockData;

export const useDashboardStore = defineStore('dashboard', () => {
  // ------- state -------
  const currentPeriodId = ref<string>(mockData.defaultPeriodId);
  const loadState = ref<LoadState>('idle');
  const errorMessage = ref<string | null>(null);
  const data = ref<PeriodDashboardData | null>(null);
  const activeTab = ref<DashboardTabKey>('overview');
  const progressLoadState = ref<LoadState>('idle');
  const progressErrorMessage = ref<string | null>(null);

  /** 原型演示用：手动切换 KPI 卡 2 的角色视角（null 表示跟随登录用户） */
  const roleOverride = ref<UserRole | null>(null);

  // ------- getters -------
  const periods = computed(() => mockData.periods);

  const currentPeriod = computed(
    () => mockData.periods.find((item) => item.id === currentPeriodId.value) ?? null,
  );

  const userRole = computed<UserRole>(() => {
    if (roleOverride.value) return roleOverride.value;
    return useAuthStore().user?.role ?? mockData.userRole;
  });

  const progress = computed(() => data.value?.progress ?? { total: 0, submitted: 0, percentage: 0 });

  const roleKpi = computed(() => {
    const d = data.value;
    if (!d) return { primaryCount: 0, submittedTotal: 0, alertCount: 0 };
    return userRole.value === 'approver' ? d.approver.kpi : d.submitter.kpi;
  });

  const kpiCard2 = computed(() => {
    const isApprover = userRole.value === 'approver';
    return {
      value: roleKpi.value.primaryCount,
      titleKey: isApprover ? 'dashboard.kpi.card2.approver.title' : 'dashboard.kpi.card2.submitter.title',
      descKey: isApprover ? 'dashboard.kpi.card2.approver.desc' : 'dashboard.kpi.card2.submitter.desc',
      subtitleKey: isApprover
        ? 'dashboard.kpi.card2.approver.subtitle'
        : 'dashboard.kpi.card2.submitter.subtitle',
    };
  });

  const submittedTotal = computed(() => roleKpi.value.submittedTotal);

  const alertCount = computed(() => roleKpi.value.alertCount);

  const todos = computed(() => (data.value?.todos ?? []).slice(0, 8));

  const hasMoreTodos = computed(() => (data.value?.todos.length ?? 0) > 8);

  const todoCounts = computed<Record<TodoType | 'all', number>>(() => {
    const all = todos.value;
    return {
      all: all.length,
      approval: all.filter((item) => item.type === 'approval').length,
      submit: all.filter((item) => item.type === 'submit').length,
      returned: all.filter((item) => item.type === 'returned').length,
    };
  });

  function todosByType(type: TodoType | 'all'): TodoItem[] {
    if (type === 'all') return todos.value;
    return todos.value.filter((item) => item.type === type);
  }

  const quickActions = computed(() => data.value?.quickActions ?? []);

  const activities = computed<ActivityItem[]>(() => (data.value?.activities ?? []).slice(0, 6));

  const departmentProgress = computed<DepartmentProgressItem[]>(() => data.value?.departmentProgress ?? []);

  const departmentStats = computed(() => {
    const list = departmentProgress.value;
    return {
      completed: list.filter((item) => item.status === 'complete').length,
      low: list.filter((item) => item.status === 'low').length,
      over: list.filter((item) => item.status === 'overbudget').length,
    };
  });

  const isLoading = computed(() => loadState.value === 'loading');
  const isError = computed(() => loadState.value === 'error');
  const isEmpty = computed(() => loadState.value === 'success' && !data.value);

  const progressLoading = computed(() => progressLoadState.value === 'loading');
  const progressError = computed(() => progressLoadState.value === 'error');
  const progressEmpty = computed(
    () => progressLoadState.value === 'success' && departmentProgress.value.length === 0,
  );

  // ------- actions -------

  /**
   * 预留真实 API 接入点：当前由 mock JSON 提供数据，
   * 后续替换为 HTTP 调用时方法签名保持不变。
   */
  async function fetchData(
    periodId?: string,
    { simulateDelay = false, simulateError = false } = {},
  ): Promise<void> {
    const targetPeriodId = periodId ?? currentPeriodId.value;
    loadState.value = 'loading';
    errorMessage.value = null;
    progressLoadState.value = 'loading';
    progressErrorMessage.value = null;

    try {
      if (simulateDelay) {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      if (simulateError) {
        throw new Error('模拟数据加载失败');
      }

      const periodData = mockData.dataByPeriod[targetPeriodId];
      if (!periodData) {
        throw new Error(`周期数据不存在: ${targetPeriodId}`);
      }

      data.value = periodData;
      currentPeriodId.value = targetPeriodId;
      loadState.value = 'success';
      progressLoadState.value = 'success';
    } catch (err) {
      loadState.value = 'error';
      errorMessage.value = err instanceof Error ? err.message : '数据加载失败';
      data.value = null;
      progressLoadState.value = 'error';
      progressErrorMessage.value = errorMessage.value;
    }
  }

  async function switchPeriod(periodId: string): Promise<void> {
    if (periodId === currentPeriodId.value && data.value) return;
    await fetchData(periodId);
  }

  async function retry(): Promise<void> {
    await fetchData();
  }

  async function retryProgress(): Promise<void> {
    await fetchData();
  }

  function setActiveTab(tab: DashboardTabKey): void {
    activeTab.value = tab;
  }

  function setRoleOverride(role: UserRole | null): void {
    roleOverride.value = role;
  }

  function clear(): void {
    data.value = null;
    loadState.value = 'idle';
    errorMessage.value = null;
    currentPeriodId.value = mockData.defaultPeriodId;
    activeTab.value = 'overview';
    progressLoadState.value = 'idle';
    progressErrorMessage.value = null;
    roleOverride.value = null;
  }

  return {
    currentPeriodId,
    loadState,
    errorMessage,
    data,
    activeTab,
    progressLoadState,
    progressErrorMessage,
    roleOverride,
    periods,
    currentPeriod,
    userRole,
    progress,
    kpiCard2,
    submittedTotal,
    alertCount,
    todos,
    hasMoreTodos,
    todoCounts,
    todosByType,
    quickActions,
    activities,
    departmentProgress,
    departmentStats,
    isLoading,
    isError,
    isEmpty,
    progressLoading,
    progressError,
    progressEmpty,
    fetchData,
    switchPeriod,
    retry,
    retryProgress,
    setActiveTab,
    setRoleOverride,
    clear,
  };
});
