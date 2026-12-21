import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useDashboardStore } from '@/stores/dashboard';

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('T-64 ~ T-76 工作台 store', () => {
  it('初始为 idle，fetchData 期间为 loading，完成后为 success 并带出 mock 数据', async () => {
    const store = useDashboardStore();

    expect(store.loadState).toBe('idle');

    const pending = store.fetchData(undefined, { simulateDelay: true });
    expect(store.loadState).toBe('loading');
    expect(store.isLoading).toBe(true);

    await pending;

    expect(store.loadState).toBe('success');
    expect(store.data).not.toBeNull();
    expect(store.progress).toEqual({ total: 80, submitted: 12, percentage: 15 });
    expect(store.todos).toHaveLength(8);
    expect(store.quickActions).toHaveLength(6);
    expect(store.activities).toHaveLength(5);
    expect(store.departmentProgress).toHaveLength(8);
  });

  it('T-72 角色感知：默认审批者，切换后 KPI 卡 2 数据源与文案 key 同步变化', async () => {
    const store = useDashboardStore();
    await store.fetchData();

    expect(store.userRole).toBe('approver');
    expect(store.kpiCard2.value).toBe(5);
    expect(store.kpiCard2.titleKey).toBe('dashboard.kpi.card2.approver.title');
    expect(store.submittedTotal).toBe(1280000);
    expect(store.alertCount).toBe(2);

    store.setRoleOverride('submitter');

    expect(store.userRole).toBe('submitter');
    expect(store.kpiCard2.value).toBe(3);
    expect(store.kpiCard2.titleKey).toBe('dashboard.kpi.card2.submitter.title');
    expect(store.submittedTotal).toBe(640000);
    expect(store.alertCount).toBe(1);
  });

  it('T-75 周期切换后 KPI / 待办 / 部门进度同步刷新为对应周期数据', async () => {
    const store = useDashboardStore();
    await store.fetchData();

    await store.switchPeriod('q2-budget');

    expect(store.currentPeriodId).toBe('q2-budget');
    expect(store.progress.percentage).toBe(31);
    expect(store.todos).toHaveLength(4);
    expect(store.departmentProgress).toHaveLength(5);
    expect(store.activities).toHaveLength(3);
  });

  it('T-76 错误态：失败后 data 清空，重试可恢复', async () => {
    const store = useDashboardStore();

    await store.fetchData(undefined, { simulateError: true });

    expect(store.loadState).toBe('error');
    expect(store.isError).toBe(true);
    expect(store.data).toBeNull();
    expect(store.errorMessage).toBeTruthy();
    expect(store.progressError).toBe(true);

    await store.retry();

    expect(store.loadState).toBe('success');
    expect(store.isError).toBe(false);
    expect(store.data).not.toBeNull();
  });

  it('T-83 页面内 Tab 默认概览，可切换到预算进度', async () => {
    const store = useDashboardStore();

    expect(store.activeTab).toBe('overview');

    store.setActiveTab('progress');
    expect(store.activeTab).toBe('progress');

    store.setActiveTab('overview');
    expect(store.activeTab).toBe('overview');
  });

  it('待办过滤计数与按类型筛选', async () => {
    const store = useDashboardStore();
    await store.fetchData();

    expect(store.todoCounts).toEqual({ all: 8, approval: 3, submit: 4, returned: 1 });
    expect(store.todosByType('approval')).toHaveLength(3);
    expect(store.todosByType('returned')).toHaveLength(1);
    expect(store.todosByType('all')).toHaveLength(8);
  });

  it('部门预算状态统计（已完成 / 进度偏低 / 超预算）', async () => {
    const store = useDashboardStore();
    await store.fetchData();

    expect(store.departmentStats).toEqual({ completed: 2, low: 1, over: 1 });
  });

  it('clear() 复位全部状态', async () => {
    const store = useDashboardStore();
    await store.fetchData();
    store.setActiveTab('progress');
    store.setRoleOverride('submitter');

    store.clear();

    expect(store.data).toBeNull();
    expect(store.loadState).toBe('idle');
    expect(store.activeTab).toBe('overview');
    expect(store.roleOverride).toBeNull();
    expect(store.currentPeriodId).toBe('q1-budget');
  });
});
