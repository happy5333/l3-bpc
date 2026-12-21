/** 当前用户角色：审批者 / 编制者 */
export type UserRole = 'approver' | 'submitter';

/** 部门预算状态（由 mock / 后端直接给出，前端不重算） */
export type DepartmentStatus = 'normal' | 'low' | 'complete' | 'overbudget';

/** 待办类型 */
export type TodoType = 'approval' | 'submit' | 'returned';

/** 最近操作类型 */
export type ActivityType =
  | 'approval-passed'
  | 'approval-rejected'
  | 'announcement'
  | 'submitted'
  | 'period-switch';

/** 模块加载态 */
export type LoadState = 'idle' | 'loading' | 'success' | 'error';

/** 工作台页面内 Tab：概览 / 预算进度 */
export type DashboardTabKey = 'overview' | 'progress';

export interface BudgetPeriod {
  id: string;
  /** 周期名称的 i18n key */
  labelKey: string;
}

export interface DepartmentProgressItem {
  /** 部门名称的 i18n key */
  nameKey: string;
  progress: number;
  submitted: number;
  total: number;
  status: DepartmentStatus;
}

export interface TodoItem {
  id: string;
  type: TodoType;
  titleKey: string;
  departmentKey: string;
  /** 相对时间的 i18n key */
  timeKey: string;
  urgency?: boolean;
  targetRoute: string;
}

export interface QuickAction {
  id: string;
  /** 图标注册表中的名称 */
  icon: string;
  titleKey: string;
  descKey: string;
  targetRoute: string;
}

export interface ActivityItem {
  id: string;
  type: ActivityType;
  titleKey: string;
  timeKey: string;
  announcementId?: string;
}

export interface RoleKpi {
  /** KPI 卡 2 的主数值 */
  primaryCount: number;
  /** KPI 卡 3 的已提交总额 */
  submittedTotal: number;
  /** KPI 卡 4 的告警数 */
  alertCount: number;
}

export interface PeriodDashboardData {
  progress: {
    total: number;
    submitted: number;
    percentage: number;
  };
  approver: { kpi: RoleKpi };
  submitter: { kpi: RoleKpi };
  todos: TodoItem[];
  quickActions: QuickAction[];
  activities: ActivityItem[];
  departmentProgress: DepartmentProgressItem[];
}

export interface DashboardMockData {
  userRole: UserRole;
  defaultPeriodId: string;
  periods: BudgetPeriod[];
  dataByPeriod: Record<string, PeriodDashboardData>;
}

export interface DashboardState {
  currentPeriodId: string;
  loadState: LoadState;
  errorMessage: string | null;
  data: PeriodDashboardData | null;
  activeTab: DashboardTabKey;
  progressLoadState: LoadState;
  progressErrorMessage: string | null;
}
