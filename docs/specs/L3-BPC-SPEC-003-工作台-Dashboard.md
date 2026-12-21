# L3-BPC-SPEC-003 工作台 Dashboard

- 关联需求：L3-BPC-REQ-003 用户工作台 Dashboard v1.5
- 状态：**已评审**（v1.3，2026-12-21；L3-BPC-REVIEW-009 结论通过，无 P0，无未闭环 P1；Dashboard store 8/8、i18n 5/5、auth 相关 43/43 前端用例通过，后端 93/93、集成 29/29、vue-tsc 与生产构建均通过；P2-1 组件目录命名差异、P2-2 三态组件无独立测试、P2-3 测试要点落地率、P2-4 Store roleOverride 为已知差异）
- 版本：v1.3
- 前置依赖：L3-BPC-SPEC-001 用户注册 v1.14（认证方案：httpOnly Cookie refresh、Pinia store 架构、路由守卫模式）
- 适用分层：前端 `views → stores → mock data`；本期无后端改动
- 文档链路：L3-BPC-REQ-003 v1.5 → L3-BPC-SPEC-003 v1.1 → 前端实现 → 测试 → 评审

---

## 一、范围与边界

### 1.1 本期交付

1. 登录后落地页 `/dashboard`，整体布局（顶栏 + 侧边栏 + 主内容区），主内容区自上而下：顶栏右侧周期选择器 → 4 张 KPI 卡 → 左右两栏（左：待办列表；右上：快捷入口 6 宫格；右下：最近操作时间线）
2. 全部 Dashboard 数据由前端 Pinia store + 独立 mock JSON 文件提供，不调用任何后端接口
3. KPI 卡 2 角色感知：审批者显示「待我审批数」、编制者显示「我的待提交数」，角色判定逻辑在 Store 内完成，组件无感知
4. 预置 vue-i18n 三语言骨架（zh-CN 完整、zh-TW/en-US 占位），所有文案通过 `$t()` / `useI18n().t()` 引用 key
5. 抽取 SCSS 主题变量文件 `client/src/assets/styles/variables.scss`，组件内无硬编码色值
6. 占位路由 `/placeholder/*` 系列一并创建，作为后续各业务 REQ 的路由骨架
7. 登录成功后默认跳转 `/dashboard`（改动 L3-BPC-REQ-001 守卫默认跳转路径）

### 1.2 Out of Scope（重申，严禁越界实现）

- 不新增任何后端接口，不改造既有后端接口
- 不做角色切换 UI、权限矩阵、完整审批链规则（仅 KPI 卡 2 数据层角色感知）
- 不做图表（折线/饼图/趋势图），仅 KPI 数字卡 + el-progress 进度条
- 不做实时推送（WebSocket / SSE）与轮询刷新
- 不做侧边栏各业务页面的具体功能与路由内容（预算编制/审批中心/预算 vs 实际分析/合并工作台/主数据管理/系统公告 → 各自独立 REQ）
- 不做周期切换的后端持久化（刷新即重置，符合 NFR-10）
- 不做主题切换、深色模式
- 不做拖拽排序、自定义 Dashboard 布局
- 不实现侧边栏其余 5 个导航项各自驱动的 Tab 结构（预算编制、审批中心、预算 vs 实际、合并工作台、主数据管理、系统公告），由各自对应 REQ 定义
- 不做 Tab 间跨状态传递（如从预算进度点某部门跳到概览 KPI 筛选）

### 1.3 关键约束清单

| 编号 | 约束 | 来源 |
| --- | --- | --- |
| C-1 | 不新增后端接口，全前端 mock | L3-BPC-REQ-003 NFR-1 |
| C-2 | 新增 vue-i18n，三套语言（zh-CN / zh-TW / en-US）均提供完整翻译，目录 `client/src/i18n/locales/{zh-CN,zh-TW,en-US}/dashboard.json`；顶栏提供语言切换器 | L3-BPC-REQ-003 NFR-11 / 假设 A-6 / FR-0l ~ FR-0o |
| C-3 | 新增 SCSS 主题变量文件 `client/src/assets/styles/variables.scss`（主色 `#1F3A5F`、辅色 `#E67E22`、背景灰 `#F4F6FA`、圆角 8px、阴影 `0 1px 4px rgba(0,0,0,0.06)`） | L3-BPC-REQ-003 NFR-5 |
| C-4 | KPI 卡 2 角色感知：mock JSON 同时提供 `approver.kpi.*` 与 `submitter.kpi.*` 两组字段，Store 按当前用户 role 选择数据源 | L3-BPC-REQ-003 FR-6 / 假设 A-4 |
| C-5 | mock 数据单独 JSON 文件 `client/src/stores/dashboard/mock/dashboard-data.json`，Store 通过静态 import 加载 | L3-BPC-REQ-003 NFR-9 / 假设 A-2 |
| C-6 | 全局布局：顶栏 + 侧边栏 + 主内容区；本期侧边栏其他页面只留路由占位 | L3-BPC-REQ-003 FR-24 |
| C-7 | 占位路由 `/placeholder/*` 系列一并创建 | L3-BPC-REQ-003 假设 A-3 |
| C-8 | 登录后默认跳转 `/dashboard`（沿用 L3-BPC-REQ-001 守卫） | L3-BPC-REQ-003 FR-24 |
| C-9 | 周期选择结果仅存 Pinia，不落 localStorage / sessionStorage | L3-BPC-REQ-003 NFR-10 |
| C-10 | Store 需预留 async fetch 方法签名（返回 Promise），便于后续接入真实 API | L3-BPC-REQ-003 NFR-1 |

---

## 二、技术栈与目录结构

### 2.1 技术栈

| 类别 | 技术 | 版本 | 说明 |
| --- | --- | --- | --- |
| 前端框架 | Vue 3 | ^3.4 | 组合式 API + `<script setup>` |
| 构建工具 | Vite | ^5 | 与既有项目一致 |
| 状态管理 | Pinia | ^2 | setup store 模式，与 `stores/auth.ts` 风格对齐 |
| 路由 | Vue Router | ^4 | 懒加载 + `meta.requiresAuth` 守卫，与 `router/index.ts` 风格对齐 |
| UI 组件库 | Element Plus | ^2.7 | 按需引入（手动 import 组件 + CSS），与 `main.ts` 既有方式一致 |
| HTTP | Axios | ^1 | 本期 Dashboard store 不使用（mock 静态 import），但 Store 预留 fetch 签名 |
| 国际化 | vue-i18n | ^9 | 新增依赖，骨架式接入，三语言预置 |
| 样式 | SCSS | - | 新增依赖；主题变量抽取到 `variables.scss` |
| 语言 | TypeScript | ^5 | 与既有项目一致 |

**技术选型决策说明**：

- **vue-i18n 新增依赖**：L3-BPC-REQ-003 NFR-11 / 假设 A-6 强制要求提前埋入国际化骨架。选 `vue-i18n@9` 而非其他方案，原因：Vue 官方维护、与 Vue 3 深度集成、支持 Composition API 下的 `useI18n()`、社区成熟。本期仅接入骨架，默认 locale 为 `zh-CN`，不提供语言切换 UI。
- **SCSS 新增依赖**：Element Plus 自身基于 SCSS，项目既有 `main.ts` 已 import 组件 CSS。用 SCSS 变量而非纯 CSS 变量的原因：变量可在嵌套、mixins、函数中复用，便于后续扩展主题 mixin；`variables.scss` 同时导出 `$primary-color` 和 `--primary-color`（CSS 变量 fallback），兼容组件内 `<style lang="scss" scoped>` 直接引用。
- **mock 数据用静态 import 而非 fetch**：Vite 支持 `import data from './data.json' assert { type: 'json' }` 或直接 `import`（Vite 默认支持 JSON），无网络延迟、首屏零网络依赖，符合 NFR-3 的 < 500ms 目标。同时 Store 预留 `async fetchData(): Promise<void>` 方法返回 `Promise`，内部先 `await new Promise(r => setTimeout(r, 300))` 再赋值，便于后续换接真实 API 时零改调用方。

### 2.2 目录结构（仅列新增/改动文件）

```
client/src/
├── i18n/                                  [新增目录]
│   ├── index.ts                          [新增：createI18n 实例，默认 locale zh-CN，fallbackLocale zh-CN，注册三语言包]
│   └── locales/                          [新增目录]
│       ├── zh-CN/
│       │   └── dashboard.json            [新增：Dashboard 完整简体中文翻译]
│       ├── zh-TW/
│       │   └── dashboard.json            [新增：繁體中文完整翻译（与 zh-CN key 一一对应）]
│       └── en-US/
│           └── dashboard.json            [新增：English 完整翻译（与 zh-CN key 一一对应）]
├── stores/
│   ├── auth.ts                           [改动：扩展 user 类型增加 role 字段]
│   └── dashboard/                        [新增目录]
│       ├── index.ts                      [新增：useDashboardStore（Pinia setup store）]
│       ├── types.ts                      [新增：Dashboard 相关 TS 类型定义]
│       └── mock/
│           └── dashboard-data.json       [新增：mock 种子数据，完整 schema 见 §三]
├── views/
│   ├── DashboardView.vue                 [新增：Dashboard 页面壳，承载 DashboardLayout]
│   ├── PlaceholderView.vue               [新增：占位页壳，接收 route.meta.placeholderKey 显示对应文案]
│   ├── dashboard/                        [新增目录]
│       ├── DashboardLayout.vue           [新增：整体布局（顶栏 + 侧边栏 + 主内容区）]
│       ├── DashboardTabs.vue             [新增：主内容区 Tab 容器（el-tabs，概览 + 预算进度），activeTab 由 Pinia 驱动]
│       ├── TopBar.vue                    [新增：顶栏 + 周期选择器]
│       ├── SideNav.vue                   [新增：侧边导航（后续各业务 REQ 的菜单骨架）]
│       ├── KpiCard.vue                   [新增：单张 KPI 卡组件（4 张共用）]
│       ├── TodoList.vue                  [新增：我的待办列表（Tab + 列表）]
│       ├── QuickActions.vue              [新增：快捷入口 6 宫格]
│       ├── RecentActivity.vue            [新增：最近操作时间线]
│       ├── BudgetProgressTab.vue         [新增：预算进度 Tab 内容（部门 el-progress 条列表 + 三态）]
│       ├── EmptyState.vue                [新增：空态占位（复用，避免组件内各自 hardcode SVG）]
│       ├── SkeletonBlock.vue             [新增：骨架屏块（封装 el-skeleton + 统一的三态判断）]
│       └── ErrorRetry.vue                [新增：错误态 + 重试按钮]
├── assets/
│   └── styles/
│       └── variables.scss                [新增：主题变量，完整清单见 §七]
├── router/
│   └── index.ts                          [改动：新增 /dashboard 与 /placeholder/* 系列路由，默认跳转改 /dashboard]
├── App.vue                               [改动：引入 SCSS 主题变量（@use 或 import）]
├── main.ts                               [改动：新增 vue-i18n 注册、新增 Dashboard 相关 Element Plus 组件的 import]
└── utils/
    └── format.ts                         [新增：纯函数工具（金额千分位、相对时间），禁止依赖 UI]
```

**文件统计**：新增 20 个文件，改动 4 个文件。符合改动规模约束（单次聚焦单一目标，文件数 > 10 已说明理由：Dashboard 作为登录后落地页涉及全局布局、状态管理、i18n、主题、占位路由多个关注点，属合理拆分）。

---

## 三、数据模型（mock JSON schema）

### 3.1 文件位置

`client/src/stores/dashboard/mock/dashboard-data.json`

Vite 静态 import：`import dashboardData from './mock/dashboard-data.json'`

### 3.2 完整 Schema

```typescript
interface DashboardMockData {
  /** 当前用户角色，用于 KPI 卡 2 数据源切换 */
  userRole: 'approver' | 'submitter';

  /** 默认选中的周期 ID（对应 periods[].id） */
  defaultPeriodId: string;

  /** 预算周期列表（顶栏下拉选项，上限 12 条） */
  periods: Period[];

  /** 按周期 ID 索引的 Dashboard 数据 */
  dataByPeriod: Record<string, PeriodDashboardData>;
}

interface Period {
  id: string;           // 如 '2026Q1'
  label: string;        // 如 '2026 Q1 编制期'
  isActive?: boolean;
}

interface PeriodDashboardData {
  /** KPI 卡 1：进度（两角色共用） */
  progress: {
    total: number;        // 应提交总数
    submitted: number;    // 已提交数
    percentage: number;   // 0-100，前端也可 submitted/total*100 实时计算，但 mock 直接提供避免边界（total=0）
  };

  /** 角色感知的 KPI 数据：approver / submitter 两套同时存在 */
  approver?: {
    kpi: {
      pendingCount: number;       // 卡 2：待我审批数
      submittedTotal: number;     // 卡 3：我已提交预算总额（CNY 分/元，mock 以元为单位）
      alertCount: number;         // 卡 4：超预算/告警条目数
    };
  };
  submitter?: {
    kpi: {
      submittedTotal: number;     // 卡 3：我已提交预算总额
      pendingSubmitCount: number; // 卡 2：我的待提交数
      alertCount: number;         // 卡 4
    };
  };

  /** 待办列表（三类合并，最多 8 条，超出由组件显示「查看全部」入口） */
  todos: TodoItem[];

  /** 快捷入口（固定 6 条，见 FR-18 顺序） */
  quickActions: QuickAction[];

  /** 最近操作（最多 6 条，超出折叠） */
  activities: ActivityItem[];

  /** 预算进度 Tab：各部门预算完成情况（与概览 Tab 并列，独立数组） */
  departmentProgress: DepartmentProgressItem[];
}

/** 部门预算进度条目（预算进度 Tab 渲染用） */
interface DepartmentProgressItem {
  name: string;                    // 部门名称，如 '销售部'
  progress: number;                // 进度百分比 0-100
  submitted: number;               // 已提交条目数
  total: number;                   // 应提交总数
  status: 'normal' | 'low' | 'complete' | 'overbudget';
  // normal：正常（>=50% 且非超预算）
  // low：偏低（<50%，非超预算）
  // complete：已完成（progress === 100）
  // overbudget：超预算（整行警示色）
}

interface TodoItem {
  id: string;
  type: 'approval' | 'submit' | 'returned';  // 待审批 / 待提交 / 被退回
  title: string;
  department: string;
  submittedAt: string;          // ISO 时间字符串
  urgency?: boolean;             // 仅 type=approval 时使用，为 true 则左侧红色竖条 + 「紧急」标签
  targetRoute: string;           // 本期占位路由，如 /placeholder/todo/123
}

interface QuickAction {
  id: string;
  icon: string;                  // Element Plus 图标名（如 'EditPen', 'Stamp'）
  titleKey: string;              // i18n key：dashboard.quick.{index}.title
  descKey: string;               // i18n key：dashboard.quick.{index}.desc
  targetRoute: string;           // 占位路由
}

interface ActivityItem {
  id: string;
  type: 'approval-passed' | 'approval-rejected' | 'announcement' | 'period-switch';
  titleKey: string;              // i18n key（部分需要参数插值如 {userName}）
  titleParams?: Record<string, string | number>;
  timestamp: string;             // ISO 时间字符串
  announcementId?: string;       // 仅 type=announcement 时有，用于跳转 /placeholder/announcement/:id
  announcementLinkKey?: string; // 「查看全文」文案 key
}
```

### 3.3 关键设计说明

1. **角色字段 `userRole`**：mock JSON 顶层直接提供，Store 可 `mockData.userRole` 读取。同时 **auth store** 的 `loadProfile()` 返回的 `UserProfile` 需扩展 `role?: 'approver' | 'submitter'` 字段（L3-BPC-SPEC-001 `UserProfile` 目前只有 id/email/createdAt，需补充 role 字段）。Store 优先用 auth store 的 role，auth store 未加载完成时 fallback 到 mock JSON 的 `userRole`。
2. **`dataByPeriod` 结构**：按周期 ID 索引，切换周期时 Store 直接 `dataByPeriod[periodId]` 取数据，无运行时计算，符合 NFR-3 性能目标。
3. **`approver` / `submitter` 同时存在**：每个周期数据同时包含两套字段，Store 的 computed 按 role 选，组件层零感知。这是假设 A-4 的核心实现。
4. **`percentage` 直接 mock 提供**：避免 `total=0` 时除以零产生 Infinity。组件显示用 mock 值（0-100），el-progress 直接绑定。
5. **i18n key 直接放在 mock 数据中**：`QuickAction.titleKey` / `ActivityItem.titleKey` 直接是 i18n key 字符串，组件消费时 `$t(item.titleKey, item.titleParams)`。好处是 mock 数据与文案解耦，后续真实 API 可直接返回 key，无需前端做映射。
6. **无后端接口依赖**：本期所有数据由静态 import 获得，完全不经过 HTTP 层。但保留 `async fetchData` 方法签名（内部 `await new Promise(r => setTimeout(r, 300))` 后赋值），用于加载态验收（L3-BPC-REQ-003 验收标准 9：手动触发 > 300ms 延迟看骨架屏）。
7. **`departmentProgress` 挂在 period 同级**：与 `kpi`、`todos`、`quickActions`、`activities` 并列在 `PeriodDashboardData` 下，不独立顶层。好处：切换周期时 departmentProgress 随 data 一并切换，无需额外 fetch。Tab 切换只换面板，不触发 fetchData（避免性能浪费，T-87 验证点）。
8. **status 枚举直接由 mock 提供**：Store 不在前端重新计算 status（如 progress < 50% 则 low），而是 mock JSON 直接给出最终值。好处：后续真实 API 返回时前端零改动；避免前端计算逻辑与后端口径不一致。

---

## 四、前端 Store 设计

### 4.1 文件位置

`client/src/stores/dashboard/index.ts`

### 4.2 类型定义（`types.ts`）

```typescript
// 从 mock JSON 派生，见 §三 schema。
// 额外定义 Store 内部状态类型：
type LoadState = 'idle' | 'loading' | 'success' | 'error';
type TabKey = 'overview' | 'progress';

interface DashboardState {
  currentPeriodId: string;                    // 当前选中周期
  loadState: LoadState;                       // 整体加载态（用于骨架屏/错误态判定）
  errorMessage: string | null;                // 错误信息
  data: PeriodDashboardData | null;           // 当前周期的 Dashboard 数据

  // --- Tab 容器相关（模块 0） ---
  activeTab: TabKey;                          // 当前选中 Tab：概览 | 预算进度

  // --- 预算进度独立三态（与 KPI/待办同等级，独立判定） ---
  progressLoadState: LoadState;               // 预算进度模块加载态
  progressErrorMessage: string | null;        // 预算进度模块错误信息
}
```

### 4.3 Store 完整设计（Pinia Setup Store，与 `stores/auth.ts` 风格对齐）

```typescript
export const useDashboardStore = defineStore('dashboard', () => {
  // ------- state -------
  const currentPeriodId = ref<string>(mockData.defaultPeriodId);
  const loadState = ref<LoadState>('idle');
  const errorMessage = ref<string | null>(null);
  const data = ref<PeriodDashboardData | null>(null);

  // 模块 0：Tab 容器状态
  const activeTab = ref<TabKey>('overview');

  // 模块 0：预算进度独立三态（与概览区整体 loadState 分开，支持各自独立骨架屏/错误态）
  const progressLoadState = ref<LoadState>('idle');
  const progressErrorMessage = ref<string | null>(null);

  // ------- getters（含角色感知 computed） -------

  // 周期列表（顶栏下拉选项）
  const periods = computed(() => mockData.periods);

  // 当前用户角色：优先用 auth store，fallback 到 mockData.userRole
  const userRole = computed<'approver' | 'submitter'>(() => {
    const authStore = useAuthStore();
    return authStore.user?.role ?? mockData.userRole;
  });

  // KPI 卡 1：进度（两角色共用）
  const progress = computed(() => data.value?.progress ?? { total: 0, submitted: 0, percentage: 0 });

  // KPI 卡 2：角色感知
  const kpiCard2 = computed(() => {
    const d = data.value;
    if (!d) return { value: 0, subKey: '' };
    if (userRole.value === 'approver') {
      return {
        value: d.approver?.kpi.pendingCount ?? 0,
        subKey: 'dashboard.kpi.card2.subtitleApprover',  // i18n key：条审批待处理
      };
    }
    return {
      value: d.submitter?.kpi.pendingSubmitCount ?? 0,
      subKey: 'dashboard.kpi.card2.subtitleSubmitter',    // i18n key：条预算待提交
    };
  });

  // KPI 卡 3：我已提交预算总额（两角色共用字段名 submittedTotal）
  const submittedTotal = computed(() => {
    const d = data.value;
    if (!d) return 0;
    const r = userRole.value;
    return (r === 'approver' ? d.approver?.kpi.submittedTotal : d.submitter?.kpi.submittedTotal) ?? 0;
  });

  // KPI 卡 4：告警数（两角色共用字段名 alertCount）
  const alertCount = computed(() => {
    const d = data.value;
    if (!d) return 0;
    const r = userRole.value;
    return (r === 'approver' ? d.approver?.kpi.alertCount : d.submitter?.kpi.alertCount) ?? 0;
  });

  // 待办（最多 8 条，截断在 Store 层完成）
  const todos = computed(() => (data.value?.todos ?? []).slice(0, 8));

  // 待办按类型过滤
  const todosByType = (type: TodoItem['type'] | 'all') =>
    computed(() => {
      if (type === 'all') return todos.value;
      return todos.value.filter(t => t.type === type);
    });

  // 是否有待办超过 8 条（控制「查看全部」入口显示）
  const hasMoreTodos = computed(() => (data.value?.todos.length ?? 0) > 8);

  // 快捷入口（固定 6 条）
  const quickActions = computed(() => data.value?.quickActions ?? []);

  // 最近操作（最多 6 条）
  const activities = computed(() => (data.value?.activities ?? []).slice(0, 6));

  // ------- 模块 0：预算进度相关 computed -------

  // 各部门预算进度列表（挂在 dataByPeriod[periodId].departmentProgress，周期切换自动联动）
  const departmentProgress = computed(() => data.value?.departmentProgress ?? []);

  // 预算进度独立三态（组件层直接用，与概览区整体三态分开）
  const progressLoading = computed(() => progressLoadState.value === 'loading');
  const progressError = computed(() => progressLoadState.value === 'error');
  const progressEmpty = computed(() => progressLoadState.value === 'success' && departmentProgress.value.length === 0);

  // 三态便捷判断（组件层直接用）
  const isLoading = computed(() => loadState.value === 'loading');
  const isError = computed(() => loadState.value === 'error');
  const isEmpty = computed(() => loadState.value === 'success' && !data.value);

  // ------- actions -------

  // 预留 async fetch 签名，返回 Promise<void>
  async function fetchData(periodId?: string, { simulateDelay = false, simulateError = false } = {}): Promise<void> {
    const targetPeriodId = periodId ?? currentPeriodId.value;
    loadState.value = 'loading';
    errorMessage.value = null;
    progressLoadState.value = 'loading';
    progressErrorMessage.value = null;

    try {
      if (simulateDelay) {
        await new Promise(r => setTimeout(r, 300));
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
      // 进度模块跟随整体错误态（同一次 fetchData 失败）
      progressLoadState.value = 'error';
      progressErrorMessage.value = errorMessage.value;
    }
  }

  // 切换周期（顶栏下拉触发）
  async function switchPeriod(periodId: string): Promise<void> {
    if (periodId === currentPeriodId.value && data.value) return;
    await fetchData(periodId);
  }

  // 重试（错误态点击重试按钮触发）
  async function retry(): Promise<void> {
    await fetchData();
  }

  // 清理（登出或组件卸载时调用）
  function clear(): void {
    data.value = null;
    loadState.value = 'idle';
    errorMessage.value = null;
    currentPeriodId.value = mockData.defaultPeriodId;
    activeTab.value = 'overview';
    progressLoadState.value = 'idle';
    progressErrorMessage.value = null;
  }

  // --- 模块 0 专属 actions ---

  // 切换 Tab（DashboardTabs 组件触发）
  function setActiveTab(tab: TabKey): void {
    activeTab.value = tab;
    // Tab 切换只换面板，不触发 fetchData，详见 T-87
  }

  // 预算进度独立重试（后续真实 API 场景预留独立 fetch 能力）
  async function retryProgress(): Promise<void> {
    // 本期数据由 fetchData 一并加载，独立重试直接复用 fetchData
    await fetchData();
  }

  return {
    // state
    currentPeriodId,
    loadState,
    errorMessage,
    data,
    activeTab,
    progressLoadState,
    progressErrorMessage,
    // getters
    periods,
    userRole,
    progress,
    kpiCard2,
    submittedTotal,
    alertCount,
    todos,
    todosByType,
    hasMoreTodos,
    quickActions,
    activities,
    departmentProgress,
    progressLoading,
    progressError,
    progressEmpty,
    isLoading,
    isError,
    isEmpty,
    // actions
    fetchData,
    switchPeriod,
    retry,
    retryProgress,
    setActiveTab,
    clear,
  };
});
```

### 4.4 Store 设计决策说明

1. **Setup Store 模式**：与 `stores/auth.ts` 保持一致（`defineStore('dashboard', () => { ... })`），不使用 Options API。
2. **角色感知逻辑完全隔离在 Store 内**：`kpiCard2`、`submittedTotal`、`alertCount` 三个 computed 内部做 role 判断，返回统一结构。组件层只消费 `store.kpiCard2.value` / `store.kpiCard2.subKey`，完全无感知角色存在。这是假设 A-4 的实现核心。
3. **auth store role 优先 + mock fallback**：因为 auth store 的 `user` 字段是 `loadProfile()` 异步填充的，Dashboard 在页面 mount 时 auth store 可能还没拿到 `role`。所以 computed 里做 fallback 到 `mockData.userRole`，保证初始化时就有值。auth store 类型需扩展 `role?: 'approver' | 'submitter'`。
4. **`fetchData` 签名预留真实 API 接入点**：内部 `simulateDelay` / `simulateError` 是 mock 专用参数，后续换接真实 API 时只需把 mock import 替换为 `get('/dashboard')` 等 HTTP 调用，方法签名不变，组件层零改动。
5. **三态独立**：`isLoading` / `isError` / `isEmpty` 三个 computed，组件层可直接 `v-if="store.isLoading"` 而不用关心内部 `loadState` 的枚举值。
6. **`clear()` 同时重置周期 ID**：符合 NFR-10（刷新即重置）。不过 `clear()` 在登出时才调用，页面刷新会重新初始化 Pinia store（周期回到 `defaultPeriodId`），两种方式殊途同归。
7. **不访问 localStorage / sessionStorage**：完全符合 NFR-10。
8. **Tab 状态独立于路由**：Tab 切换通过 Pinia `activeTab` 驱动，不映射独立路由（URL 始终是 `/dashboard`）。好处：URL 简洁、刷新即重置 Tab 状态（默认回概览，符合 NFR-10）。详见 §六补充说明。
9. **预算进度独立三态**：`progressLoadState` / `progressErrorMessage` 与概览区整体 `loadState` 分开管理。本期 fetchData 同时覆盖两者，但数据模型已预留独立控制能力（后续真实 API 接入后，预算进度可能单独走一个端点，此时独立重试 `retryProgress` 直接复用 fetchData 签名即可）。
10. **Tab 切换不触发 fetchData**：`setActiveTab` 只改 `activeTab` ref，不调用 fetchData。数据在首次进入 Dashboard 时由 fetchData 一次性拉回（含 departmentProgress），Tab 切换只是换面板显示。T-87 验证点。

---

## 五、组件拆分

### 5.1 组件总览与职责边界

所有 Dashboard 组件**严禁发起业务 API 请求**，严禁依赖除 Pinia store 外的全局业务状态。组件只做「怎么展示」和「怎么交互」。

| 组件 | 文件 | 职责 | i18n key 前缀 |
| --- | --- | --- | --- |
| DashboardLayout | `views/dashboard/DashboardLayout.vue` | 整体布局壳：顶栏 + 侧边栏 + 主内容区，CSS Grid/Flex 排布 | `dashboard.layout` |
| DashboardTabs | `views/dashboard/DashboardTabs.vue` | 模块 0：主内容区 Tab Bar（el-tabs），两个 Tab（概览 + 预算进度），activeTab 由 Pinia 驱动；组件级切换（非路由级） | `dashboard.tabs` |
| AppTabsBar | `views/layout/AppTabsBar.vue` | 模块 0-A：**应用级多页签导航**，渲染 `openedTabs` 页签集合，支持切换/关闭，工作台页签不可关闭；由路由变化驱动增删 | `app.tabs` |
| LanguageSwitcher | `views/layout/LanguageSwitcher.vue` | 模块 0-B：**顶栏语言切换器**，`el-select` 三选项（简体中文 / 繁體中文 / English），`v-model` 绑定 `useLocaleStore().locale`，切换即调 `i18n.global.locale.value`，无需刷新页面 | `app.language` |
| TopBar | `views/dashboard/TopBar.vue` | 顶栏：应用名 + 周期选择器（el-select）+ 用户信息 | `dashboard.topbar` |
| SideNav | `views/dashboard/SideNav.vue` | 侧边导航：固定菜单 6 项，active 态 | `dashboard.sidebar` |
| KpiCard | `views/dashboard/KpiCard.vue` | 单张 KPI 卡（4 张共用）：卡 1 显示 el-progress、卡 2-4 显示数字；支持三态 + 警示色 | `dashboard.kpi.card{n}` |
| TodoList | `views/dashboard/TodoList.vue` | 待办列表：Tab 切换（全部/待审批/待提交/被退回）+ 列表 + 空态 + 骨架屏 + 错误态 | `dashboard.todo` |
| QuickActions | `views/dashboard/QuickActions.vue` | 快捷入口 6 宫格：静态（仅空态），无加载/错误态 | `dashboard.quick` |
| RecentActivity | `views/dashboard/RecentActivity.vue` | 最近操作：时间线 + 空态 + 骨架屏 + 错误态 | `dashboard.activity` |
| BudgetProgressTab | `views/dashboard/BudgetProgressTab.vue` | 模块 0：预算进度 Tab 内容，el-table 渲染部门进度列表（内嵌 el-progress），三态独立 | `dashboard.progress` |
| EmptyState | `views/dashboard/EmptyState.vue` | 通用空态占位：接收 titleKey / descKey / actionKey 显示对应文案 + SVG | `dashboard.empty` |
| SkeletonBlock | `views/dashboard/SkeletonBlock.vue` | 骨架屏封装：接收 `{ rows, rowHeight }` 渲染 el-skeleton | 无（容器级） |
| ErrorRetry | `views/dashboard/ErrorRetry.vue` | 错误态：错误文案 + 「重试」按钮，emits `retry` | `dashboard.error` |

### 5.2 各组件详细规格

#### DashboardLayout.vue

```
props: 无
emits: 无
依赖: TopBar、SideNav、DashboardView（主内容）
布局策略:
  - 根容器: height: 100vh; display: flex;
  - SideNav: width: 200px; flex-shrink: 0;
  - 右侧容器: flex: 1; display: flex; flex-direction: column; min-width: 0;
  - TopBar: height: 56px; flex-shrink: 0;
  - 主内容: flex: 1; overflow-y: auto; padding: 16px;
  - 主内容区顶部增加 DashboardTabs（40px），位于 KPI 卡片区上方
响应式: < 768px 时 SideNav 折叠（仅图标）或隐藏
```

#### DashboardTabs.vue（模块 0：Tab 容器）

```
props: 无（全 Pinia 驱动）
emits: 无
依赖: useDashboardStore()
核心实现:
  - 渲染 Element Plus el-tabs，v-model 绑定 store.activeTab
  - 两个 TabPane：
      pane-label="$t('dashboard.tabs.overview')"   name="overview"
      pane-label="$t('dashboard.tabs.progress')"   name="progress"
  - Tab 切换触发 store.setActiveTab(tab)（内部直接 ref 赋值，不调 fetchData）
  - 每个 TabPane 内放独立的滚动容器（overflow-y: auto；height: calc(100% - 40px)），确保 Tab 切换后各自保留滚动位置（T-89）
  - DashboardLayout 的主内容容器结构调整为：
      <el-tabs height="100%">
        <el-tab-pane label="概览" name="overview">
          <div class="scroll-area" ref="overviewScrollRef">
            <!-- 原模块 1~6：KPI 卡 + 待办 + 快捷 + 最近 -->
          </div>
        </el-tab-pane>
        <el-tab-pane label="预算进度" name="progress">
          <div class="scroll-area" ref="progressScrollRef">
            <BudgetProgressTab />
          </div>
        </el-tab-pane>
      </el-tabs>
  - 组件通过 v-show / keep-alive 控制两个面板同时挂载（避免切换时重新渲染导致数据丢失）
样式约定:
  - Tab Bar 高度 40px，与 Element Plus 默认一致
  - active Tab 下划线颜色 = var(--primary-color)
  - el-tabs 撑满主内容区剩余高度
i18n key:
  dashboard.tabs.overview
  dashboard.tabs.progress
设计决策:
  - Tab 切换不触发 fetchData，数据由首次进入 Dashboard 时一次性加载（departmentProgress 随 PeriodDashboardData 一并返回）
  - Tab 状态存 Pinia activeTab，不落 localStorage，刷新重置回概览（NFR-10 合规）
```

#### BudgetProgressTab.vue（模块 0：预算进度 Tab 内容）

```
props: 无
emits:
  goOverview: []                  // 空态按钮「返回概览」触发
依赖: useDashboardStore()
核心渲染:
  - 三态判定（独立于概览区整体三态）:
      ErrorRetry  ← v-if="store.progressError"       @retry="store.retryProgress()"
      SkeletonBlock ← v-else-if="store.progressLoading" :rows="5"
      EmptyState  ← v-else-if="store.progressEmpty"   titleKey="dashboard.progress.empty.title" actionKey="dashboard.progress.empty.action" @action="$emit('goOverview')"
      el-table    ← v-else                            :data="store.departmentProgress"
  - el-table 列定义:
      列 1: 部门名               prop="name"            label="$t('dashboard.progress.col.department')"    width=200
      列 2: 进度条（内嵌 el-progress）  label="$t('dashboard.progress.col.progress')"
            el-progress :percentage="row.progress" :color="progressColor(row.status)" :stroke-width="14"
            颜色映射（progressColor 工具函数，纯函数放 utils/format.ts）:
              'normal'     → CSS 变量 var(--progress-normal) (#1F3A5F)
              'complete'   → CSS 变量 var(--progress-normal) (#1F3A5F，与 normal 同色，下方状态列用 tag 区分)
              'low'        → CSS 变量 var(--progress-low) (#E67E22)
              'overbudget' → CSS 变量 var(--progress-overbudget) (#F56C6C)
      列 3: 已提交/应提交        label="$t('dashboard.progress.col.count')"
            内容: `${row.submitted} / ${row.total}`
      列 4: 状态标签（el-tag）   label="$t('dashboard.progress.col.status')"
            el-tag type="success"    v-if="row.status === 'complete'"     :label="$t('dashboard.progress.status.complete')"
            el-tag type="danger"     v-else-if="row.status === 'overbudget'" :label="$t('dashboard.progress.status.overbudget')"
            el-tag type="warning"    v-else-if="row.status === 'low'"     :label="$t('dashboard.progress.status.low')"
            el-tag type="info"       v-else                               :label="$t('dashboard.progress.status.normal')"
  - 整行警示: status=overbudget 的行，el-table 行样式 row-class-name 返回 'row-overbudget'，背景色浅红 rgba(#F56C6C, 0.05)
  - el-table 设置 stripe=false、border=true、size='default'
  - 无分页（部门数量有限，预期 <= 20 行）
三态独立:
  - 骨架屏 5 行（比待办多 1 行，因为是表格 4 列）
  - 错误态复用 ErrorRetry，按钮触发 store.retryProgress()
  - 空态复用 EmptyState，主按钮「返回概览」→ emit('goOverview') → DashboardTabs 监听后 store.setActiveTab('overview')
空态按钮交互（DashboardTabs 监听）:
  <BudgetProgressTab @go-overview="store.setActiveTab('overview')" />
i18n key:
  dashboard.progress.title
  dashboard.progress.col.department
  dashboard.progress.col.progress
  dashboard.progress.col.count
  dashboard.progress.col.status
  dashboard.progress.status.normal
  dashboard.progress.status.low
  dashboard.progress.status.complete
  dashboard.progress.status.overbudget
  dashboard.progress.empty.title
  dashboard.progress.empty.action
设计决策:
  - status 颜色映射用纯函数 progressColor() 而非 computed，因为每行独立渲染，函数更简洁
  - 整行警示通过 el-table row-class-name 实现，避免在列内重复判断
  - progressLoadState 本期随概览区整体 fetchData 一并管理，后续真实 API 独立时 Store 模型无需改动
```

#### TopBar.vue

```
props: 无
emits: 无（内部直接操作 dashboard store）
依赖: useDashboardStore()
核心实现:
  - 左侧: 应用 Logo + 名称（硬编码或 i18n，key: dashboard.topbar.appName）
  - 右侧: el-select 周期选择器（v-model 绑定 dashboard.currentPeriodId）
    options 来自 store.periods
    切换触发 store.switchPeriod(periodId)
    支持 filterable = false、placeholderKey = 'dashboard.topbar.selectPlaceholder'
    下拉样式: max-height 240px，超出滚动（FR-3）
  - 用户信息区域（预留，本期显示 mock 用户邮箱或占位）
i18n key:
  dashboard.topbar.appName
  dashboard.topbar.selectPlaceholder
  dashboard.topbar.userPlaceholder
```

#### SideNav.vue

```
props: 无
emits: 无（内部 router-link）
菜单项（固定 6 项，后续各业务 REQ 对应实现）:
  1. 工作台 Dashboard     → /dashboard           active
  2. 预算编制              → /placeholder/budget
  3. 审批中心              → /placeholder/approval-center
  4. 预算 vs 实际分析       → /placeholder/budget-vs-actual
  5. 合并工作台            → /placeholder/consolidation
  6. 主数据管理            → /placeholder/master-data
  7. 系统公告              → /placeholder/announcement

每项含: icon（Element Plus el-icon）+ title（$t 引用）
i18n key:
  dashboard.sidebar.dashboard
  dashboard.sidebar.budget
  dashboard.sidebar.approvalCenter
  dashboard.sidebar.budgetVsActual
  dashboard.sidebar.consolidation
  dashboard.sidebar.masterData
  dashboard.sidebar.announcement
```

#### KpiCard.vue（4 张共用，通过 prop 区分）

```
props:
  cardNumber: 1 | 2 | 3 | 4              // 卡编号
  titleKey: string                        // 标题 i18n key
  value: number | string                  // 显示值
  subKey: string                          // 副标题 i18n key
  unit?: string                           // 单位（卡 3 为 'CNY' 或空）
  showProgress?: boolean                  // 仅卡 1 为 true，显示 el-progress
  progressPercentage?: number             // 卡 1 的进度百分比
  isAlert?: boolean                       // 是否警示态（卡 4 > 0 时为 true，驱动辅色橙）
  isLoading?: boolean                     // 骨架屏
  isEmpty?: boolean                       // 空态（值为 0 时仍显示数字，不单独显示空态组件）
  isError?: boolean                       // 错误态
emits:
  retry: []                               // 错误态重试
布局:
  - 顶部: 标题（左对齐，16px bold）
  - 中部: 大数字（右对齐，24px，卡 1 显示进度条 + 百分比）
  - 底部: 副标题（右对齐，12px 灰；卡 2 为 0 时副标题变灰）
警示态:
  - isAlert 为 true 时，数字颜色 = $warning-color（$E67E22）
  - 卡片 border-top: 3px solid $warning-color（浅提示，不破坏卡片整体）
i18n key（每张卡各有 titleKey，由父组件传入）:
  dashboard.kpi.card1.title
  dashboard.kpi.card2.title
  dashboard.kpi.card3.title
  dashboard.kpi.card4.title
  dashboard.kpi.card2.subtitleApprover   // "条审批待处理"
  dashboard.kpi.card2.subtitleSubmitter  // "条预算待提交"
  dashboard.kpi.card3.currency           // 卡 3 的 CNY 或 "元"
```

#### TodoList.vue

```
props: 无
emits: 无（内部直接操作 store 和 router）
依赖: useDashboardStore(), useRouter()
Tab 结构: 全部 | 待审批 | 待提交 | 被退回（默认全部）
列表项渲染:
  - 左侧红色竖条（type=approval 且 urgency=true 时）
  - 类型图标（Element Plus el-icon 按 type 区分）
  - 紧急标签（type=approval 且 urgency=true 时显示 el-tag）
  - 标题 + 部门 + 相对时间（utils/format.ts 格式化）
交互:
  - 点击条目 → router.push(item.targetRoute)
  - 底部「查看全部」（store.hasMoreTodos = true 时显示）→ router.push('/placeholder/todo-center')
三态:
  - isLoading: SkeletonBlock（4 行骨架）
  - isError: ErrorRetry + emit retry → store.retry()
  - isEmpty（全部 Tab 为 0）: EmptyState + 主按钮「去新建预算表」→ router.push('/placeholder/budget')
i18n key:
  dashboard.todo.title
  dashboard.todo.tabAll / tabApproval / tabSubmit / tabReturned
  dashboard.todo.viewAll
  dashboard.todo.emptyTitle / emptyAction
  dashboard.todo.urgentLabel
```

#### QuickActions.vue

```
props: 无
emits: 无（内部 router.push）
依赖: useDashboardStore(), useRouter()
渲染: store.quickActions（固定 6 条）
布局: CSS Grid，grid-template-columns: repeat(3, 1fr); gap: 16px;
响应式: < 992px → repeat(2, 1fr); < 768px → 1fr
hover 效果: transform: translateY(-2px); box-shadow 加深 1 档（从 0 1px 4px 到 0 4px 12px）
交互: 点击 → router.push(action.targetRoute)
无加载/错误态（静态内容，若 quickActions 为空则显示 EmptyState）
i18n key:
  dashboard.quick.title
  dashboard.quick.{index}.title  // index = 0..5
  dashboard.quick.{index}.desc
```

#### RecentActivity.vue

```
props: 无
emits: 无
依赖: useDashboardStore(), useRouter()
渲染: store.activities（最多 6 条，超出折叠为「查看更多」）
类型图标四色:
  approval-passed   → 绿色 #67C23A
  approval-rejected → 红色 #F56C6C
  announcement      → 蓝色 #409EFF
  period-switch     → 灰色 #909399
时间: utils/format.ts 相对时间格式化（3 分钟前 / 2 小时前 / 昨天 15:30）
系统公告类型: 标题加粗 + 末尾「查看全文」链接 → router.push(/placeholder/announcement/:id)
三态: 同 TodoList（骨架 3 行 / ErrorRetry / EmptyState「暂无动态」）
i18n key:
  dashboard.activity.title
  dashboard.activity.viewMore
  dashboard.activity.emptyTitle
  dashboard.activity.announcementLink
```

#### EmptyState.vue（通用）

```
props:
  titleKey: string                       // 主标题 i18n key
  descKey?: string                       // 描述 i18n key
  actionKey?: string                     // 主按钮文案 key（有则渲染）
  svgName?: 'todo' | 'activity' | 'kpi'  // SVG 占位图区分
emits:
  action: []                             // 主按钮点击
实现: 内嵌 SVG（inline，不用外部文件），尺寸 80x80，居中
```

#### SkeletonBlock.vue

```
props:
  rows: number                           // 骨架行数
  rowHeight?: number                     // 每行高度 px，默认 20
  animate?: boolean                      // 动画，默认 true
emits: 无
实现: 封装 el-skeleton，:rows="rows" :animated="animate"，每行用不同宽度的 placeholder
```

#### ErrorRetry.vue

```
props:
  messageKey?: string                    // 错误文案 i18n key，默认 dashboard.error.default
emits:
  retry: []
实现: 错误图标（el-icon Warning）+ 文案 + el-button「重试」
i18n key:
  dashboard.error.default
  dashboard.error.retryBtn
```

---

## 六、路由表

### 6.1 改动文件

`client/src/router/index.ts`

### 6.2 新增路由

```typescript
// 默认跳转从 /profile 改为 /dashboard
{ path: '/', redirect: '/dashboard' },

// Dashboard（需登录）
{
  path: '/dashboard',
  name: 'dashboard',
  component: () => import('@/views/DashboardView.vue'),
  meta: { requiresAuth: true },
},

// 占位路由（6 条 + 详情通配）
{
  path: '/placeholder/budget',
  name: 'placeholder-budget',
  component: () => import('@/views/PlaceholderView.vue'),
  meta: { requiresAuth: true, placeholderKey: 'placeholder.budget' },
},
{
  path: '/placeholder/approval-center',
  name: 'placeholder-approval-center',
  component: () => import('@/views/PlaceholderView.vue'),
  meta: { requiresAuth: true, placeholderKey: 'placeholder.approvalCenter' },
},
{
  path: '/placeholder/budget-vs-actual',
  name: 'placeholder-budget-vs-actual',
  component: () => import('@/views/PlaceholderView.vue'),
  meta: { requiresAuth: true, placeholderKey: 'placeholder.budgetVsActual' },
},
{
  path: '/placeholder/consolidation',
  name: 'placeholder-consolidation',
  component: () => import('@/views/PlaceholderView.vue'),
  meta: { requiresAuth: true, placeholderKey: 'placeholder.consolidation' },
},
{
  path: '/placeholder/master-data',
  name: 'placeholder-master-data',
  component: () => import('@/views/PlaceholderView.vue'),
  meta: { requiresAuth: true, placeholderKey: 'placeholder.masterData' },
},
{
  path: '/placeholder/announcement',
  name: 'placeholder-announcement',
  component: () => import('@/views/PlaceholderView.vue'),
  meta: { requiresAuth: true, placeholderKey: 'placeholder.announcement' },
},
// 通配详情占位（待办详情 / 公告详情）
{
  path: '/placeholder/todo/:id',
  name: 'placeholder-todo-detail',
  component: () => import('@/views/PlaceholderView.vue'),
  meta: { requiresAuth: true, placeholderKey: 'placeholder.todoDetail' },
  props: true,
},
{
  path: '/placeholder/announcement/:id',
  name: 'placeholder-announcement-detail',
  component: () => import('@/views/PlaceholderView.vue'),
  meta: { requiresAuth: true, placeholderKey: 'placeholder.announcementDetail' },
  props: true,
},
{
  path: '/placeholder/todo-center',
  name: 'placeholder-todo-center',
  component: () => import('@/views/PlaceholderView.vue'),
  meta: { requiresAuth: true, placeholderKey: 'placeholder.todoCenter' },
},
```

### 6.3 既有路由守卫兼容性

- 所有新增路由的 `meta.requiresAuth: true`，自动被 L3-BPC-SPEC-001 的 `beforeEach` 守卫覆盖（未登录跳转 `/login?redirect=...`）
- `meta.guestOnly` 路由不变
- **改动**：默认跳转从 `/` → `/profile` 改为 `/` → `/dashboard`。登录成功后的跳转也相应改为 `/dashboard`（LoginView.vue 中默认 redirect 值）

### 6.4 路由汇总

| 路由 | 名称 | 懒加载 | 守卫 | 来源 |
| --- | --- | --- | --- | --- |
| `/dashboard` | dashboard | 是 | requiresAuth | 本期新增 |
| `/placeholder/budget` | placeholder-budget | 是 | requiresAuth | 本期新增 |
| `/placeholder/approval-center` | placeholder-approval-center | 是 | requiresAuth | 本期新增 |
| `/placeholder/budget-vs-actual` | placeholder-budget-vs-actual | 是 | requiresAuth | 本期新增 |
| `/placeholder/consolidation` | placeholder-consolidation | 是 | requiresAuth | 本期新增 |
| `/placeholder/master-data` | placeholder-master-data | 是 | requiresAuth | 本期新增 |
| `/placeholder/announcement` | placeholder-announcement | 是 | requiresAuth | 本期新增 |
| `/placeholder/todo-center` | placeholder-todo-center | 是 | requiresAuth | 本期新增 |
| `/placeholder/todo/:id` | placeholder-todo-detail | 是 | requiresAuth | 本期新增 |
| `/placeholder/announcement/:id` | placeholder-announcement-detail | 是 | requiresAuth | 本期新增 |

### 6.5 Tab 与路由关系说明

**关键决策：两层 Tab 语义不同，不可混淆。**

| 层级 | 组件 | 驱动力 | 生命周期 |
| --- | --- | --- | --- |
| **应用级页签**（模块 0-A） | AppTabsBar | 路由变化（`router.afterEach`） | 跨页面保留，关闭才销毁 |
| **页面内 Tab**（模块 0） | DashboardTabs | Pinia `activeTab` | 离开 `/dashboard` 后重置 |

**应用级页签（AppTabsBar）**

- 页签由路由驱动：`router.afterEach` 中若 `to.meta.tabTitle` 存在且未在 `openedTabs` 中，则 push 新页签；侧边栏点击本质是路由跳转，因此无需单独调用「开签」方法
- 页签字段：`{ routeName, path, titleKey, closable }`；`/dashboard` 对应页签 `closable: false`，常驻不可关闭
- 关闭页签：`store.closeTab(path)` → 若关闭的是激活项，取右侧相邻（无则取左侧最后一个）并 `router.push` 过去；关闭非激活项仅移除
- 刷新页面：`openedTabs` 仅存 Pinia 内存，重置为 `[工作台]`（符合 NFR-10 无浏览器存储约定）
- 页签标题取 `route.meta.tabTitle` 的 i18n key，随 locale 切换自动更新

**页面内 Tab（DashboardTabs）**

- `/dashboard` 路由只映射一个组件（DashboardView → DashboardLayout），Tab 切换通过 Pinia `activeTab` ref 驱动 DashboardTabs.vue 内的 `el-tabs v-model` 完成
- URL 始终保持 `/dashboard` 简洁形态，概览和预算进度不映射独立子路由（如 `/dashboard?tab=progress`）
- 刷新页面（F5）后 Tab 状态重置为 `overview`（符合 NFR-10 无浏览器存储约定）
- 侧边栏切换到其他导航项时，进入对应路由（如 `/placeholder/budget`），该路由自身决定是否有页面内 Tab（由各业务 REQ 定义）

---

## 七、i18n key 命名规范与主题变量

### 7.0 语言切换实现（模块 0-B）

**实例化**（`i18n/index.ts`）：

```ts
import { createI18n } from 'vue-i18n';
import zhCN from './locales/zh-CN/dashboard.json';
import zhTW from './locales/zh-TW/dashboard.json';
import enUS from './locales/en-US/dashboard.json';

export const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  fallbackLocale: 'zh-CN',
  messages: {
    'zh-CN': zhCN,
    'zh-TW': zhTW,
    'en-US': enUS,
  },
});
```

**切换器**（`LanguageSwitcher.vue`）：

- `el-select` 三个 `el-option`：`zh-CN` / `zh-TW` / `en-US`，标签本身为各语言的自称（不随当前语言翻译，符合语言切换器的通行做法）
- 选择后写 `localeStore.setLocale(value)` → 内部执行 `i18n.global.locale.value = value` + `document.documentElement.lang = value`
- **仅内存**：不写 `localStorage`，刷新回 `zh-CN`（沿用 NFR-10）

**状态保持**：

- 语言切换只是响应式文案重渲染，**不触发路由跳转、不清空任何 store**
- 已打开页签（`openedTabs`）、待办过滤 Tab（local state）、KPI 角色（local state）、主 Tab（`activeTab`）、周期选择（local state）全部原样保留

**翻译完整性约束**：

- 三份 JSON 的**叶子 key 集合必须完全一致**，缺译时由 `fallbackLocale: 'zh-CN'` 兜底
- 禁止把中文直接写进 `zh-TW` / `en-US` 作为「临时值」；确无译法时留空字符串并标注 TODO
- 数字与货币格式不做 locale 化（本期固定 `¥` + 千分位），仅文案翻译

### 7.1 i18n key 命名规范

**格式**：`dashboard.{module}.{submodule}.{key}`

**前缀约定**：所有 Dashboard 相关文案以 `dashboard.` 开头，其他模块（如 placeholder）以 `placeholder.` 开头。

#### 完整 key 清单（zh-CN/dashboard.json 顶层）

```json
{
  "layout": {
    "mainContentPadding": "16px"
  },
  "topbar": {
    "appName": "BPC 预算管理系统",
    "selectPlaceholder": "选择预算周期",
    "userPlaceholder": "用户"
  },
  "sidebar": {
    "dashboard": "工作台",
    "budget": "预算编制",
    "approvalCenter": "审批中心",
    "budgetVsActual": "预算 vs 实际分析",
    "consolidation": "合并工作台",
    "masterData": "主数据管理",
    "announcement": "系统公告"
  },
  "kpi": {
    "card1": {
      "title": "整体预算进度",
      "subtitle": "当前周期已提交 / 应提交"
    },
    "card2": {
      "title": "待处理事项",
      "subtitleApprover": "条审批待处理",
      "subtitleSubmitter": "条预算待提交",
      "subtitleZero": "暂无待处理"
    },
    "card3": {
      "title": "已提交总额",
      "subtitle": "当前周期累计提交",
      "currency": "元"
    },
    "card4": {
      "title": "待关注告警",
      "subtitle": "条需关注"
    }
  },
  "todo": {
    "title": "我的待办",
    "tabAll": "全部",
    "tabApproval": "待审批",
    "tabSubmit": "待提交",
    "tabReturned": "被退回",
    "viewAll": "查看全部",
    "emptyTitle": "暂无待办",
    "emptyAction": "去新建预算表",
    "urgentLabel": "紧急"
  },
  "quick": {
    "title": "快捷入口",
    "0": { "title": "新建预算表", "desc": "从零开始创建一份新的预算表" },
    "1": { "title": "审批中心", "desc": "集中处理等待你审批的预算条目" },
    "2": { "title": "预算 vs 实际分析", "desc": "对比预算与实际支出的差异分析" },
    "3": { "title": "合并工作台", "desc": "执行期末/季末预算合并操作" },
    "4": { "title": "主数据管理", "desc": "维护组织、科目、人员等主数据" },
    "5": { "title": "系统公告", "desc": "查看最新的系统通知与公告" }
  },
  "activity": {
    "title": "最近操作",
    "viewMore": "查看更多",
    "emptyTitle": "暂无动态",
    "announcementLink": "查看全文"
  },
  "empty": {
    "todo": { "title": "暂无待办", "desc": "" },
    "activity": { "title": "暂无动态", "desc": "" }
  },
  "error": {
    "default": "数据加载失败",
    "retryBtn": "重试"
  },
  "tabs": {
    "overview": "概览",
    "progress": "预算进度"
  },
  "progress": {
    "title": "预算进度",
    "col": {
      "department": "部门",
      "progress": "进度",
      "count": "已提交 / 应提交",
      "status": "状态"
    },
    "status": {
      "normal": "正常",
      "low": "偏低",
      "complete": "已完成",
      "overbudget": "超预算"
    },
    "empty": {
      "title": "暂无可展示的部门预算进度",
      "action": "返回概览"
    }
  }
}
```

#### 组件使用示例

```vue
<!-- KPI 卡 title/subtitle -->
{{ $t(props.titleKey) }}
{{ $t(props.subKey) }}

<!-- QuickActions 固定索引 key -->
{{ $t(`dashboard.quick.${index}.title`) }}

<!-- 带插值参数的 activity title -->
{{ $t(item.titleKey, item.titleParams) }}
```

#### zh-TW / en-US 占位文件规范

- key 结构与 zh-CN **完全一致**，value 可为空字符串 `""` 或复用 zh-CN 简体
- 注释中注明 `// TODO: 完整翻译待后续补充`
- 不允许缺失 key（缺失 key 时 vue-i18n 默认显示 key 本身，会暴露 key 路径给用户）

### 7.2 主题变量文件

**文件位置**：`client/src/assets/styles/variables.scss`

**完整变量清单**：

```scss
// ========== 品牌色 ==========
$primary-color: #1F3A5F;        // 主色（深蓝，SAP 蓝调）
$secondary-color: #E67E22;      // 辅色（橙，警示/超预算）
$bg-gray: #F4F6FA;              // 背景灰

// 语义化色
$success-color: #67C23A;
$warning-color: #E67E22;        // = $secondary-color
$danger-color: #F56C6C;
$info-color: #909399;

// 文字色
$text-primary: #303133;
$text-regular: #606266;
$text-secondary: #909399;
$text-placeholder: #C0C4CC;

// 边框色
$border-color: #DCDFE6;
$border-color-light: #E4E7ED;

// ========== 间距 ==========
$spacing-xs: 4px;
$spacing-sm: 8px;
$spacing-md: 16px;
$spacing-lg: 24px;
$spacing-xl: 32px;

// ========== 圆角 ==========
$border-radius-base: 8px;
$border-radius-sm: 4px;
$border-radius-lg: 12px;

// ========== 阴影 ==========
$shadow-base: 0 1px 4px rgba(0, 0, 0, 0.06);
$shadow-hover: 0 4px 12px rgba(0, 0, 0, 0.08);
$shadow-card: 0 2px 8px rgba(0, 0, 0, 0.04);

// ========== 字号 ==========
$font-size-xs: 12px;
$font-size-sm: 14px;
$font-size-base: 16px;
$font-size-lg: 18px;
$font-size-xl: 24px;
$font-size-xxl: 32px;

// ========== 布局尺寸 ==========
$topbar-height: 56px;
$sidebar-width: 200px;
$sidebar-collapsed-width: 56px;
$main-padding: 16px;
$gap-module: 16px;

// ========== 进度条状态色（模块 0：预算进度 Tab 专用） ==========
// 与 Element Plus 主题变量对齐，progressColor() 工具函数在 TypeScript 侧直接映射这些色值
$progress-normal: #1F3A5F;             // normal + complete 共用
$progress-low: #E67E22;                 // 偏低进度
$progress-overbudget: #F56C6C;          // 超预算警示

// ========== CSS 变量 fallback ==========
// 供非 SCSS 上下文（如 :root 或 inline style）使用
:root {
  --primary-color: #{$primary-color};
  --secondary-color: #{$secondary-color};
  --bg-gray: #{$bg-gray};
  --border-radius-base: #{$border-radius-base};
  --shadow-base: #{$shadow-base};

  // 进度条状态色（模块 0：预算进度 Tab 专用）
  // 与 Element Plus 主题变量对齐，供 BudgetProgressTab.vue 的 progressColor() 函数引用
  --progress-normal: #1F3A5F;        // 主色深蓝（normal + complete 共用，下方状态 tag 再作颜色区分）
  --progress-low: #E67E22;            // 辅色橙（偏低进度）
  --progress-overbudget: #F56C6C;     // Element Plus danger 红（超预算警示）
}
```

**引入方式**：

- 组件内 SCSS：`<style lang="scss" scoped> @use '@/assets/styles/variables.scss' as *; </style>`（或 Vite 配置 `additionalData` 自动注入）
- 全局样式：`App.vue` 的 `<style>` 块内 `@use './assets/styles/variables.scss' as *;`
- **禁止组件内硬编码** `#1F3A5F`、`#E67E22`、`#F4F6FA`、`8px`、`rgba(0,0,0,0.06)` 等字面量

---

## 八、加载态 / 空态 / 错误态实现策略

### 8.1 三态判定逻辑

| 状态 | 判定条件 | 模块 |
| --- | --- | --- |
| 骨架屏 | `store.isLoading === true` | KPI 卡、待办、最近操作 |
| 空态 | `store.isEmpty === true` 或 模块自身数据数组 length === 0 | 待办（全部 Tab 为 0）、快捷入口（quickActions 为空）、最近操作（activities 为空） |
| 错误态 | `store.isError === true` | KPI 卡、待办、最近操作 |

**优先级**：骨架屏 > 错误态 > 正常态（空态是正常态的特例）

```vue
<!-- 待办列表典型三态写法 -->
<template>
  <ErrorRetry v-if="store.isError" @retry="store.retry()" />
  <SkeletonBlock v-else-if="store.isLoading" :rows="4" />
  <EmptyState v-else-if="store.todos.length === 0" titleKey="dashboard.todo.emptyTitle" ... />
  <TodoListContent v-else :todos="store.todos" />
</template>
```

### 8.2 骨架屏实现

- 使用 Element Plus `ElSkeleton` 组件，按需引入（与 `ElButton` 同方式手动 import）
- KPI 卡骨架：4 个数字 + 1 个小标题行，`ElSkeleton :rows="2"` + 不同 width 的 `placeholder`
- 待办骨架：4 行，每行一个横向条
- 最近操作骨架：3 行，每行一个圆形头像 + 横向条（时间线样式）

### 8.3 空态实现

- `EmptyState.vue` 通用组件：内嵌 inline SVG（80x80）+ 标题 + 可选主按钮
- 三种 SVG 区分：todo（对勾打清单样式）、activity（时钟/时间线样式）、kpi（柱状图空态样式）
- **不允许组件内各自 hardcode SVG**

### 8.4 错误态实现

- `ErrorRetry.vue` 通用组件：`el-icon + Warning` + 错误文案（默认 `dashboard.error.default`）+ `el-button type="primary"`「重试」
- 点击重试 → 触发父组件监听的 `@retry` 事件 → 父组件调用 `store.retry()`
- Store 的 `retry()` 内部调用 `fetchData()`，状态流转 loading → success / error 自动处理

### 8.5 KPI 卡独立三态

KPI 卡 4 张**每一张独立支持三态**（NFR-2 要求）。实现方式：

- Store 不区分 4 张卡的 loadState（本期全局 loading/error），但 KpiCard 组件通过 props `isLoading/isError` 控制
- 本期 4 张卡的 loading/error 统一跟随 Store 全局状态，预留 prop 接口便于后续差异化

---

## 九、响应式断点策略

### 9.1 断点定义

| 断点 | 宽度范围 | 主要变化 |
| --- | --- | --- |
| 桌面 | >= 1200px | KPI 4 列并排 |
| 平板 | 992px - 1199px | KPI 2 列 2 行 |
| 小平板 | 768px - 991px | KPI 2 列 2 行 + 侧边栏折叠为 56px 仅图标 |
| 移动端 | < 768px | KPI 单列堆叠 + 侧边栏隐藏（汉堡菜单展开） |

### 9.2 具体实现

**KPI 卡换行**（CSS Grid）：

```scss
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: $gap-module;
}

@media (max-width: 1199px) {
  .kpi-grid { grid-template-columns: repeat(2, 1fr); }
}

@media (max-width: 767px) {
  .kpi-grid { grid-template-columns: 1fr; }
}
```

**主内容左右两栏堆叠**：

```scss
.main-grid {
  display: grid;
  grid-template-columns: 2fr 1fr;   // 左栏（待办）2 份宽，右栏（快捷+最近）1 份宽
  gap: $gap-module;
}

@media (max-width: 991px) {
  .main-grid { grid-template-columns: 1fr; }
}
```

**侧边栏折叠**：

- >= 768px：`width: $sidebar-width (200px)`
- 768px - 991px：`width: $sidebar-collapsed-width (56px)`，仅显示图标
- < 768px：隐藏或抽屉式展开

**快捷入口宫格**：

```scss
.quick-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: $gap-module;
}

@media (max-width: 1199px) { .quick-grid { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 767px)  { .quick-grid { grid-template-columns: 1fr; } }
```

---

## 十、工具函数（`utils/format.ts`）

本期新增纯函数工具文件，**禁止依赖 UI、禁止依赖 Pinia store、禁止依赖路由**。

```typescript
/**
 * 金额千分位格式化
 * 1280000 → '1,280,000'
 * 1280000.50 → '1,280,000.50'
 */
export function formatCurrency(amount: number, fractionDigits = 2): string;

/**
 * 相对时间格式化
 * ISO 时间 → '3 分钟前' / '2 小时前' / '昨天 15:30' / '2026-12-14'
 * 阈值: < 1 分钟 → 刚刚; < 1 小时 → N 分钟前; < 24 小时 → N 小时前;
 *       < 48 小时 → 昨天 HH:mm; 同年 → MM-DD HH:mm; 跨年 → YYYY-MM-DD
 */
export function formatRelativeTime(isoString: string): string;
```

**使用示例**：

```vue
<span>{{ formatCurrency(store.submittedTotal) }}</span>
<span>{{ formatRelativeTime(item.submittedAt) }}</span>
```

---

## 十一、主入口改动（`main.ts`）

### 11.1 新增依赖注册

```typescript
// 新增 vue-i18n 实例
import i18n from '@/i18n';
app.use(i18n);

// 新增 Element Plus 组件
import {
  ElSelect, ElOption, ElTag, ElSkeleton, ElSkeletonItem, ElProgress,
  ElEmpty, ElIcon, ElButton, ElMessageBox
} from 'element-plus';

app.use(ElSelect);
app.use(ElOption);
app.use(ElTag);
app.use(ElSkeleton);
app.use(ElSkeletonItem);
app.use(ElProgress);
app.use(ElEmpty);
app.use(ElIcon);
// ElButton 既有
// ... 对应 CSS import
import 'element-plus/theme-chalk/el-select.css';
import 'element-plus/theme-chalk/el-skeleton.css';
import 'element-plus/theme-chalk/el-progress.css';
import 'element-plus/theme-chalk/el-tag.css';
```

### 11.2 改动汇总

| 改动点 | 说明 |
| --- | --- |
| 新增 `app.use(i18n)` | 注册 vue-i18n |
| 新增 Element Plus 组件 import | Dashboard 用到的新组件 |
| 新增 `@import '@/assets/styles/variables.scss'` | 或在 App.vue 内全局引入 |

---

## 十二、auth store 扩展（L3-BPC-SPEC-001 补充）

**改动文件**：`client/src/stores/auth.ts`

**改动内容**：扩展 `UserProfile` 类型，增加 `role` 字段。

```typescript
// api/auth.ts 或 stores/auth.ts 内
interface UserProfile {
  id: number;
  email: string;
  createdAt: string;
  role?: 'approver' | 'submitter';   // 新增
}
```

**auth store 的 `loadProfile()`**：返回值包含 role。本期后端 `GET /api/auth/me` 暂不返回 role（L3-BPC-SPEC-001 未定义），mock 模式下 Dashboard store fallback 到 `mockData.userRole`。后续后端补齐 role 字段后，auth store 直接获得，Dashboard store 的 computed 自动切换（无需改动）。

---

## 十三、测试要点

沿用 L3-BPC-SPEC-001 的 T-xx 编号体系，本期从 **T-41** 起。

| 编号 | 用例 | 前置条件 | 预期结果 |
| --- | --- | --- | --- |
| T-41 | Store：角色感知 KPI 卡 2（approver） | mock `userRole='approver'` | `store.kpiCard2.value` = `d.approver.kpi.pendingCount`；`store.kpiCard2.subKey` = `dashboard.kpi.card2.subtitleApprover` |
| T-42 | Store：角色感知 KPI 卡 2（submitter） | mock `userRole='submitter'` | `store.kpiCard2.value` = `d.submitter.kpi.pendingSubmitCount`；subKey 为 subtitleSubmitter |
| T-43 | Store：auth store role 优先于 mock role | auth store `user.role='submitter'`、mock `userRole='approver'` | `store.userRole` 实际值 = `'submitter'`；KPI 卡 2 数据源走 submitter |
| T-44 | Store：auth store role 未加载时 fallback | auth store `user=null`、mock `userRole='approver'` | `store.userRole` fallback 到 `'approver'`，不报错 |
| T-45 | Store：fetchData 正常路径 | 周期 ID 有效 | `loadState` → loading → success；`data` 有值；`isLoading`=false, `isError`=false, `isEmpty`=false |
| T-46 | Store：fetchData 无效周期 ID | 周期 ID 不存在于 `dataByPeriod` | `loadState` → error；`errorMessage` 包含「周期数据不存在」；`data=null` |
| T-47 | Store：fetchData simulateDelay > 300ms | `fetchData({ simulateDelay: true })` | 在 300ms 内 `isLoading`=true；300ms 后变为 success |
| T-48 | Store：fetchData simulateError | `fetchData({ simulateError: true })` | `loadState` → error；`isError`=true；`errorMessage` 非 null |
| T-49 | Store：retry 从 error 恢复 | 先触发 error 态后调用 retry | `loadState` → loading → success；`data` 恢复正常值 |
| T-50 | Store：switchPeriod 切换到不同周期 | 两个周期都在 `dataByPeriod` 中 | `data` 切换为新周期数据；KPI/待办/最近操作全部刷新 |
| T-51 | Store：switchPeriod 切换到同周期（已有数据） | 同周期，已有 data | 直接 return，不触发 loading，性能无浪费 |
| T-52 | Store：clear 重置状态 | 已加载数据 | `data=null, loadState='idle', errorMessage=null, currentPeriodId=mockData.defaultPeriodId` |
| T-53 | 组件：三态触发（骨架屏） | Store `isLoading=true` | KPI 卡、TodoList、RecentActivity 均显示各自骨架屏；快捷入口不显示骨架屏（静态） |
| T-54 | 组件：三态触发（错误态） | Store `isError=true` 且调用 `store.retry()` 后恢复 | ErrorRetry 组件出现；点击重试按钮后数据恢复，正常态展示 |
| T-55 | 组件：空态（待办全部 Tab 为 0） | mock todos 为空数组 | TodoList 显示 EmptyState + 主按钮「去新建预算表」 |
| T-56 | 组件：空态（最近操作为空） | mock activities 为空数组 | RecentActivity 显示 EmptyState |
| T-57 | 组件：卡 4 警示态 | `store.alertCount > 0` | KPI 卡 4 数字颜色为 `$secondary-color (#E67E22)`；border-top 3px 警示色；副标题不变灰 |
| T-58 | 组件：卡 4 非警示态 | `store.alertCount === 0` | 数字颜色为 `$text-primary (#303133)`；无警示 border |
| T-59 | 组件：快速入口 6 项齐全 | mock quickActions 有 6 项 | QuickActions 渲染 6 张卡，图标 + 标题 + 描述全部通过 `$t(key)` 渲染，无硬编码文案 |
| T-60 | 组件：待办 Tab 过滤 | mock todos 含三类 | Tab 切换到「待审批」时仅显示 type=approval 的条目；切换回「全部」显示完整 |
| T-61 | 组件：待办紧急标记 | 某条 todo `urgency=true, type=approval` | 左侧有红色竖条 + 「紧急」标签（el-tag，颜色 danger） |
| T-62 | 组件：最近操作时间线四色区分 | activities 含四种 type | approval-passed=绿、rejected=红、announcement=蓝、period-switch=灰 |
| T-63 | 组件：最近操作相对时间格式 | 24 小时内、48 小时内、超过 48 小时 | 分别显示「X 小时前」「昨天 HH:mm」「YYYY-MM-DD」 |
| T-64 | 组件：待办条目跳转 | 点击任意待办 | `router.push(item.targetRoute)` 被调用，进入对应占位路由 |
| T-65 | 组件：快捷入口跳转 | 点击任意快捷入口 | `router.push(action.targetRoute)` 被调用 |
| T-66 | i18n：zh-CN 完整覆盖 | 所有 Dashboard 组件渲染 | 无 `[dashboard.xxx.yyy]` 格式的 key 字符串直接出现在页面上（key 缺失会显示 key 本身） |
| T-67 | i18n：zh-TW / en-US key 存在 | 切换 locale（测试模式下） | vue-i18n 不报 `[missing key: ...]` 警告（value 可为空但 key 必须存在） |
| T-68 | 主题变量：组件无硬编码 | grep `#1F3A5F` / `#E67E22` / `#F4F6FA` / `rgba(0,0,0,0.06)` / `border-radius: 8px` | 组件源码中无上述字面量，全部从 variables.scss 引入 |
| T-69 | mock 数据隔离 | grep `dashboard-data.json` 除 Store 外 | 其他组件/工具文件无直接 import mock JSON，数据消费全部经 Pinia store |
| T-70 | 响应式：1100px 宽度 | 浏览器窗口 resize 到 1100px | KPI 卡从 4 列变为 2 列 2 行；快捷入口 3 列不变 |
| T-71 | 响应式：768px 宽度 | 浏览器窗口 resize 到 768px 以下 | KPI 单列堆叠；主内容两栏变为单列；侧边栏折叠或隐藏 |
| T-72 | 路由守卫：未登录访问 /dashboard | 无 access token | 自动跳转 `/login?redirect=/dashboard`（由 L3-BPC-SPEC-001 守卫覆盖，本期回归） |
| T-73 | 路由懒加载 | 打开 devtools Network 面板 | 每个 Dashboard 相关组件（DashboardView / DashboardLayout / KpiCard 等）按需加载，初始 bundle 不含 |
| T-74 | 登录后默认跳转 | 登录成功（模拟 access token 写入） | 进入 `/dashboard`（而非 `/profile`） |
| T-75 | 周期选择切换后数据联动 | 切换周期 2026Q2 → 2026Q3 | 4 张 KPI、待办、最近操作全部刷新为 Q3 数据；顶栏显示 Q3 名称 |
| T-76 | 周期选择刷新重置 | 选中周期 Q2 后 F5 刷新 | 回到 `defaultPeriodId`（如 Q1），周期不持久化（符合 NFR-10） |
| T-77 | 无浏览器存储新约定 | Dashboard 相关代码 | 不调用 `localStorage.setItem` / `sessionStorage.setItem`（符合 NFR-10） |
| T-78 | 路由守卫：已登录访问 /login | auth store isAuthenticated = true | 自动跳转 `/dashboard`（guestOnly 守卫） |
| T-79 | 无障碍：周期选择器键盘导航 | 按 Tab 聚焦周期选择器后按 ↑ ↓ Enter | 选项可键盘选择；Enter 确认切换 |
| T-80 | 无障碍：待办条目聚焦 | 按 Tab 遍历待办列表 | 每条可聚焦；Enter 触发跳转；焦点样式不被 outline: none 粗暴移除 |
| T-81 | 构建体积：Dashboard 页面懒加载 | `pnpm build` 后查看 dist | Dashboard 相关代码在独立 chunk 中；Element Plus 按需引入的组件未被全部打包 |
| T-82 | 占位路由可用性 | 访问 6 个 /placeholder/* 路由 | PlaceholderView 正常渲染，显示 `meta.placeholderKey` 对应的 i18n 文案 |
| T-83 | Tab Bar 可见性 + 默认选中 | 侧边栏选中「工作台」进入 /dashboard | DashboardTabs.vue 渲染，Tab Bar 可见（高度 40px），「概览」Tab 默认选中 |
| T-84 | 预算进度 Tab 数据正确性 | 切换到「预算进度」Tab | BudgetProgressTab.vue 渲染；各部门 name、progress、submitted、total、status 与 mock JSON `departmentProgress` 数组完全一致（数量、值、顺序） |
| T-85 | status=overbudget 视觉 | mock 某部门 `status='overbudget'` | 进度条颜色 = `var(--progress-overbudget)` (#F56C6C 红)；状态标签 el-tag type="danger" 显示「超预算」；整行背景色浅红 |
| T-86 | status=complete 视觉 | mock 某部门 `status='complete'` 且 `progress=100` | 进度条颜色 = `var(--progress-normal)` (#1F3A5F 深蓝 100%)；状态标签 el-tag type="success" 绿色「已完成」 |
| T-87 | Tab 切换不触发 fetchData | 在 store.fetchData() 内打 console.log 或 vitest spy；切换 Tab（概览 → 预算进度 → 概览） | fetchData 调用次数为 0（Tab 切换只改 activeTab ref，不触发网络请求或 mock 加载） |
| T-88 | 预算进度空态按钮返回概览 | mock `departmentProgress: []`；空态下点击「返回概览」按钮 | BudgetProgressTab emit('goOverview')；DashboardTabs 监听后调用 store.setActiveTab('overview')；Tab 切回概览面板 |
| T-89 | Tab 切换保留滚动位置 | 概览 Tab 内滚动到中部；切到预算进度 Tab 再切回概览 | 概览 Tab 的 scrollTop 保持原位（两个独立容器各自滚动，不互相影响） |
| T-90 | 页签初始态 | 登录后进入 `/dashboard` | AppTabsBar 仅渲染「工作台」1 个页签，且该页签**无关闭按钮**（DOM 中不存在 `.tab-close`） |
| T-91 | 点击菜单动态开签 | 点击侧边栏「预算编制」 | 页签栏变为 2 个（工作台 + 预算编制），新页签为激活态，`route.path === '/placeholder/budget'`，侧边栏「预算编制」高亮，面包屑末级为「预算编制」 |
| T-92 | 重复点击不重复开签 | 连续 2 次点击「预算编制」 | `openedTabs.length` 保持 2；不产生重复 key；第二次仅激活不新增 |
| T-93 | 关闭当前激活页签 | 打开 3 个页签（工作台/预算编制/审批中心），激活「审批中心」后点其关闭按钮 | 审批中心页签移除；自动激活右侧相邻（无则左侧最后一个）；`router` 同步跳转到新激活页签路径 |
| T-94 | 关闭非激活页签 | 激活「工作台」，点击「预算编制」页签的关闭按钮 | 预算编制页签移除；激活项仍为「工作台」；路由不发生跳转 |
| T-95 | 页签不落浏览器存储 | 打开多个页签后 F5 刷新；grep 源码 | 刷新后仅剩「工作台」；`localStorage` / `sessionStorage` 无页签相关写入 |
| T-96 | 页签栏溢出横向滚动 | 打开全部 6 个页签且窗口宽度 1280px | 页签栏出现横向滚动条（高 3px），页签不换行、不撑破布局；`overflow-x: auto` 生效 |
| T-97 | 语言切换器渲染 | 进入工作台 | 顶栏出现语言下拉（带地球图标），当前值为「简体中文」，展开后有 3 个选项：简体中文 / 繁體中文 / English |
| T-98 | 切换繁體中文全站生效 | 选择「繁體中文」 | 侧边栏（工作台/預算編製/審批中心/主資料管理）、面包屑、页签标题、页面内 Tab（概覽/預算進度）、KPI 卡、待办（我的待辦/待審批）、快捷入口、最近動態、预算进度表头（部門/進度/狀態）、状态标签（已完成/進度偏低）、占位页文案、搜索框 placeholder、周期下拉均变为繁體；无中文简体残留 |
| T-99 | 切换 English 全站生效 | 选择「English」 | 同上各区域均变为英文（Dashboard / Budget Planning / Department / Progress / Status / Normal / Completed…）；HTML `lang` 属性同步为 `en-US` |
| T-100 | 切换语言保持 UI 状态 | 打开 3 个页签、待办过滤切到「被退回」、KPI 切编制者视角、主 Tab 切到预算进度，再切换语言 | 页签数量与激活项不变、待办仍只显示「被退回」条目、KPI 仍为编制者数据、主 Tab 仍在预算进度；刷新后语言回到简体中文且页签重置（符合 NFR-10） |

### 测试环境

- **前端单元测试**：`client/` 下 vitest 测试，覆盖 Store 的 fetchData / switchPeriod / retry 行为（T-41 ~ T-52）；组件的 i18n key、三态渲染（T-53 ~ T-68）；路由守卫（T-72、T-78）
- **手工验收**：响应式（T-70、T-71）、周期切换联动（T-75、T-76）、a11y（T-79、T-80）、构建体积（T-81）需在浏览器 / devtools 手工或 E2E 验证
- **mock 隔离 / 无浏览器存储**（T-69、T-77）：通过 grep 静态扫描验证

---

## 十四、变更记录

| 日期 | 版本 | 说明 |
| --- | --- | --- |
| 2026-12-14 | v1.0 | 初稿，基于 L3-BPC-REQ-003 v1.4 产出；覆盖技术栈选型、目录结构、数据模型、Store 设计、组件拆分、路由表、i18n 规范、主题变量、三态策略、响应式断点、工具函数、主入口改动、auth store 扩展、测试要点 T-41 ~ T-82 |
| 2026-12-14 | v1.1 | 按 L3-BPC-REQ-003 v1.5 新增**模块 0（主内容区 Tab 容器）**：新增 DashboardTabs.vue（el-tabs 概览 + 预算进度 Tab，Pinia activeTab 驱动，组件级切换非路由级）和 BudgetProgressTab.vue（部门进度列表，el-table 内嵌 el-progress，四色 status + 三态独立）两个组件；mock 扩 PeriodDashboardData.departmentProgress 数组；Store 扩 activeTab ref + departmentProgress computed + 预算进度独立 progressLoadState/progressErrorMessage + setActiveTab/retryProgress 两个 action；i18n 追加 tabs/progress 完整 key 清单；主题变量追加进度状态色 SCSS + CSS 变量；Out of Scope 追加其余侧边项 Tab 结构和 Tab 跨状态传递；新增测试要点 T-83 ~ T-89 |
| 2026-12-14 | v1.2 | 按 L3-BPC-REQ-003 v1.6 新增**模块 0-A（应用级多页签导航）**：新增 AppTabsBar.vue（渲染 openedTabs、支持切换/关闭、工作台常驻不可关闭，由 `router.afterEach` 路由驱动增删）；§6.5 重写为「两层 Tab 语义对照表」，明确应用级页签（路由驱动、跨页面保留）与页面内 Tab（Pinia 驱动、离开重置）的区别；新增测试要点 T-90 ~ T-96 |
| 2026-12-14 | v1.3 | 按 L3-BPC-REQ-003 v1.7 新增**模块 0-B（语言切换）**：新增 LanguageSwitcher.vue（el-select 三语切换，绑定 locale store）；三套语言包由「zh-CN 完整 + 其余占位」改为**三语均完整翻译**且叶子 key 必须一一对应；§7.0 补充 i18n 实例化示例、切换器行为、状态保持与翻译完整性约束；新增测试要点 T-97 ~ T-100 |
| 2026-12-14 | v1.4 | **实现阶段对齐**（按 UI 原型落地，不改需求）：① 视觉与交互以 `L3-BPC-SPEC-003-工作台-Dashboard-prototype.html` 为基准，列表/进度/骨架等改用自定义样式组件（`data-table` / `progress-track` / `SkeletonBlock` / `ErrorRetry`），不再引入 el-table / el-tabs / el-progress / el-skeleton，Element Plus 仅保留登录注册页所需组件；② 侧边栏按 L3-BPC-REQ-003 FR-0d 落 6 项（工作台 + 5 个业务占位），系统公告仅通过快捷入口/最近动态进入，不占侧边栏；③ 待办与最近动态的文案统一走 i18n key（`titleKey` / `departmentKey` / `timeKey`），mock JSON 不存中文文案；④ i18n key 实际分层为 `app.*`（外壳）、`dashboard.*`（工作台）、`placeholder.*`（占位页），KPI 卡为 `dashboard.kpi.card{1..4}.*`，与 §7.1 清单语义一致、命名按实现收敛；⑤ 新增 `tests/dashboard-store.spec.ts`、`tests/app-tabs.spec.ts`、`tests/i18n-locales.spec.ts` 覆盖 T-64~T-76、T-83、T-90~T-100 |

---

## 十五、待评审关注项

1. **auth store role 字段来源**：本期后端 `GET /api/auth/me` 暂不返回 role，Dashboard store fallback 到 `mockData.userRole`。是否同意后续后端补齐 role 字段后 Dashboard store 自动切换（无需改动组件）？
2. **快捷入口 6 项顺序**：FR-18 固定顺序已纳入，是否与产品确认图标选择？
3. **侧边栏菜单项数**：L3-BPC-REQ-003 假设 A-3 提到的 6 项，实际写了 7 项（含 Dashboard 自身），是否同意？
4. **KPI 卡 4 警示色触发条件**：当前设计 `alertCount > 0` 时变橙，`= 0` 时不变灰（保持正常色），是否与产品确认？
5. **快速入口 / 待办详情等跳转的占位路由命名**：`/placeholder/todo/:id`、`/placeholder/announcement/:id`、`/placeholder/todo-center` 是否已在后续 REQ 中预占用？
6. **vue-i18n + SCSS 新增依赖**：是否同意？（项目新增一个功能，新增依赖是必要的；如团队有锁定依赖策略请确认版本号）
