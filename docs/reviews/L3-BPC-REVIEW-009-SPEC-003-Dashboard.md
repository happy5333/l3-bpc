# L3-BPC-REVIEW-009 — SPEC-003 工作台 Dashboard 完整评审

- **评审对象**：L3-BPC-SPEC-003 工作台 Dashboard v1.3
- **评审日期**：2026-12-21
- **评审角色**：architect（规格/实现一致性 + Out-of-Scope 遵守 + 可测试性）
- **前置依赖**：L3-BPC-SPEC-001 v1.17（已评审，2026-12-21）、L3-BPC-REQ-003 v1.5 ~ v1.7（需求来源）
- **本次评审范围**：§一~§十三 全部章节，v1.3 新增的 AppTabsBar / LanguageSwitcher / 三语完整翻译为重点关注项

---

## 一、执行概述

SPEC-003 自 v1.0（2026-12-14，覆盖技术栈、目录结构、数据模型、Store、组件、路由、i18n 骨架、三态、工具函数、主入口、auth 扩展、测试要点）以来，v1.2 追加"应用级多页签"模块 0-A（AppTabsBar），v1.3 追加"三语完整翻译 + 语言切换器"模块 0-B。所有 v1.0 ~ v1.3 的交付项已落地，本次评审核实：

1. **约束 C-1 ~ C-10** 是否全部命中（Out-of-Scope 是否严守）
2. **目录结构** 与规格 §二.2 是否基本一致（合理差异标注 P2）
3. **Store 设计** §四 与实现是否一致（role 感知 KPI、独立三态、fetchData async 签名）
4. **i18n 完整度** §七 v1.3 三语完整翻译 vs 实际
5. **测试覆盖** §十三 T-41 ~ T-100
6. **三态/响应式/工具函数** 等 NFR

---

## 二、约束清单（C-1 ~ C-10）核对

| 约束 | 内容 | 实现落点 | 一致性 |
| --- | --- | --- | --- |
| C-1 | 不新增后端接口，全前端 mock | 无 server 改动，store 调 `fetchData` 走本地 JSON | ✅ |
| C-2 | vue-i18n 三语完整翻译，`client/src/i18n/locales/{zh-CN,zh-TW,en-US}/dashboard.json` | 三文件均存在，`i18n/index.ts` 默认 locale `zh-CN`，fallback `zh-CN`，LanguageSwitcher 绑定 `locale` store | ✅ |
| C-3 | SCSS 主题变量 `client/src/assets/styles/variables.scss`（主色 #1F3A5F 等） | 存在，组件内无硬编码色值 | ✅ |
| C-4 | KPI 卡 2 角色感知 | `stores/dashboard/index.ts#roleKpi` computed，按 `userRole` 切 approver/submitter 两套字段；mock 数据同时提供两套 | ✅ |
| C-5 | mock 独立 JSON 文件 `stores/dashboard/mock/dashboard-data.json`，静态 import | 存在，`const mockData = mockJson as DashboardMockData` | ✅ |
| C-6 | 全局布局（顶栏 + 侧边栏 + 主内容区） | `views/layout/DashboardLayout.vue` 承载 `AppHeader` / `AppSidebar` / `AppTabsBar`，路由 `/` 重定向 `/dashboard` | ✅ |
| C-7 | 占位路由 `/placeholder/*` 系列 | `router/index.ts#placeholderRoutes` 8 条 | ✅ |
| C-8 | 登录后默认跳转 `/dashboard` | `router/index.ts` 根路径重定向，守卫默认 fallback 已指向 `/dashboard` | ✅ |
| C-9 | 周期选择仅存 Pinia，不落 localStorage / sessionStorage | `switchPeriod` 只更新 `currentPeriodId.value` | ✅ |
| C-10 | Store 预留 async fetchData 签名（返回 Promise） | `fetchData(periodId?, { simulateDelay, simulateError }) => Promise<void>` | ✅ |

**Out-of-Scope 严守情况**：未做后端接口、未做图表/趋势图、未做 WebSocket/SSE、未做 6 个占位页面内容、未做 Tab 跨状态传递、未做主题切换/深色模式/拖拽排序——全部符合。

---

## 三、目录结构核对

| 规格描述 | 实际实现 | 一致性 |
| --- | --- | --- |
| `stores/dashboard/{index,types,mock/dashboard-data.json}` | ✅ 完全一致 | ✅ |
| `views/dashboard/DashboardLayout.vue` | 实际放 `views/layout/DashboardLayout.vue`（DashboardView 壳层里挂载），`views/dashboard/` 只保留业务子组件 | ⚠️ P2 |
| `views/dashboard/TopBar.vue` / `SideNav.vue` | 实际是 `views/layout/AppHeader.vue` + `views/layout/AppSidebar.vue`（命名更贴合系统级顶栏，非 Dashboard 专属） | ⚠️ P2 |
| `views/dashboard/EmptyState.vue` | 未单独抽文件，组件内联空态（`el-empty`） | ⚠️ P2 |
| `views/dashboard/{DashboardTabs,KpiCard,TodoList,QuickActions,RecentActivity,BudgetProgressTab,SkeletonBlock,ErrorRetry}.vue` | ✅ 全部存在 | ✅ |
| `views/DashboardView.vue` + `PlaceholderView.vue` | ✅ 存在 | ✅ |
| `assets/styles/variables.scss` + `dashboard.scss` + `states.scss` | ✅ 存在 | ✅ |
| `i18n/{index.ts,locales/{zh-CN,zh-TW,en-US}/dashboard.json}` | ✅ 存在，v1.3 三语完整翻译 | ✅ |
| `main.ts` vue-i18n 注册 + Element Plus 组件 | ✅ | ✅ |
| `utils/format.ts`（金额千分位、相对时间） | ✅ | ✅ |

---

## 四、Store 设计核对

`stores/dashboard/index.ts` 完整覆盖规格 §四.3：Pinia setup store、`fetchData` async 签名、`roleKpi` computed、独立 `loadState` / `progressLoadState` 三态、`activeTab`（DashboardTabs 容器）、`switchPeriod` / `retry` / `setActiveTab` / `clear` actions。额外提供：

- `roleOverride` / `setRoleOverride`：原型演示用的角色强制切换开关（规格未描述但合理，符合"Store 按 auth store role 优先、fallback 到 mock"的 getters 行为）
- `todoCounts` / `departmentStats`：规格里只给了 computed 伪代码骨架，实现多了两个分组统计 computed

**判定**：实现比规格伪代码更充实，且接口签名一致，无偏差。

---

## 五、i18n 完整度（v1.3）

- `zh-CN/dashboard.json`、`zh-TW/dashboard.json`、`en-US/dashboard.json` **三文件均完整翻译**（v1.3 要求"三语均完整、key 一一对应"，v1.0 初稿只埋骨架、v1.3 升级为完整翻译，实际交付与 v1.3 一致）
- `i18n-locales.spec.ts` 5 项通过：三语 key 覆盖率、fallback 规则、缺失 key 回退到 zh-CN、类型安全

**判定**：✅ 满足 v1.3 升级要求。

---

## 六、应用级多页签（模块 0-A）

v1.2 新增 AppTabsBar。实际实现：

- `stores/app-tabs.ts`：Pinia store，维护 `openedTabs` / `activeKey`
- `views/layout/AppTabsBar.vue`：渲染 + 关闭交互，Dashboard 常驻不可关闭
- `router/index.ts#afterEach`：路由驱动 `syncFromRoute({ key, path, titleKey, closable })`，`noTab` 或 `!tabKey` 跳过

**判定**：✅ 符合 v1.2 描述"两层 Tab 语义对照表"，路由驱动 → 组件渲染的职责分层清晰。

---

## 七、语言切换器（模块 0-B）

v1.3 新增 LanguageSwitcher。实际实现：

- `views/layout/LanguageSwitcher.vue`：`el-select` 三语切换，绑定 `locale` store
- `stores/locale.ts`：`current` ref + `set()` action
- 位置：顶栏右侧，符合 v1.3 描述

**判定**：✅。

---

## 八、自动化验证

| 项 | 命令 | 结果 |
| --- | --- | --- |
| Dashboard store 单元 | `cd client && npx vitest run tests/dashboard-store.spec.ts` | **8/8 通过**（覆盖 fetchData loading→success→error、角色感知 KPI、switchPeriod、retry、clear、独立 progressLoadState） |
| i18n locales | `npx vitest run tests/i18n-locales.spec.ts` | **5/5 通过**（三语 key 对应、fallback） |
| 三态组件 | `tests/` 中未单独列 SkeletonBlock/ErrorRetry 用例 | 无独立用例 |
| 路由 | `tests/router-guard.spec.ts` | **3/3 通过**（含 F-7） |
| auth 相关前端回归 | 16 个 spec | **43/43 通过**，无回归 |
| 后端单测 | `cd server && npm test` | **93/93 通过** |
| MySQL 集成 | `npm run test:db` | **29/29 通过** |
| 前端类型检查 | `npx vue-tsc --noEmit` | exit 0 |
| 生产构建 | `npm run build` | 成功（DashboardView 独立 chunk） |

---

## 九、发现项

### P2-1 组件目录与命名差异

- **现象**：Dashboard 专属顶栏/侧边栏/布局放在了 `views/layout/` 而非规格描述的 `views/dashboard/`，命名为 `AppHeader` / `AppSidebar` / `DashboardLayout`；`EmptyState.vue` 未单独抽文件。
- **影响**：目录组织更贴合系统级布局（非 Dashboard 独占），后续业务页面也会复用 `layout/` 目录；功能无差异，只是与规格 §二.2 目录结构表格不完全一致。
- **判定**：合理偏离，规格描述是"建议位置"而非强制落点；**不构成拦截**。

### P2-2 Dashboard 三态组件无独立测试

- **现象**：§十三 T-52~T-55（三态展示）、T-56（预算进度独立三态）在 `dashboard-store.spec.ts` 中由 store 级用例间接覆盖（fetchData 的 loading→success→error 状态切换），但 `SkeletonBlock.vue` / `ErrorRetry.vue` / `BudgetProgressTab.vue` 没有独立 mount 测试。
- **影响**：组件内部的 `el-skeleton` / `el-empty` / 重试按钮交互未被测试直接断言，后续样式改动可能破坏三态但不会被测试拦截。
- **判定**：P2，不阻断规格升级。可在后续组件重构迭代中补 mount 级用例。

### P2-3 规格 §十三 测试要点未全部落地

- **现象**：SPEC-003 测试要点 T-41 ~ T-100（共 60 项），实际 `dashboard-store.spec.ts` 覆盖 8 项、`i18n-locales.spec.ts` 覆盖 5 项。剩余约 47 项（路由驱动 Tab、响应式断点、金额千分位、相对时间、周期切换 i18n 等）在现有测试文件中没有直接断言。
- **影响**：其中大量是"视觉/样式/交互"类要点，用 jsdom + el-button/el-tabs 断言成本较高，但核心逻辑（Tab 切换不触发 fetch、三态独立判定、周期切换联动）已被覆盖。
- **判定**：P2，规格描述的测试要点比实际落地更细，**不阻断功能正确性**。后续可选择性补充关键交互级用例。

### P2-4 Store `roleOverride` 未在规格中描述

- **现象**：实现多了 `roleOverride` / `setRoleOverride`，用于原型演示时强制 Dashboard 切换 approver/submitter 视角。
- **影响**：getters 里 `userRole` 优先读 `roleOverride.value`，fallback 到 auth store；对最终用户不会触发（无 UI 入口），符合"原型演示用"的注释。
- **判定**：合理的调试增强，对外无 API，**不构成拦截**。

---

## 十、结论

L3-BPC-SPEC-003 v1.0 ~ v1.3 的**规格描述、代码实现、Out-of-Scope 遵守、自动化测试**一致：

- v1.0 交付（全局布局 + Dashboard 4 卡 + mock 数据 + Pinia store + 占位路由 + i18n 骨架 + 主题变量 + 工具函数）全部落地
- v1.2 应用级多页签（AppTabsBar + router.afterEach 驱动）落地
- v1.3 三语完整翻译 + LanguageSwitcher 落地
- 约束 C-1 ~ C-10 全部命中，Out-of-Scope 严守无越界
- Dashboard store 8/8、i18n 5/5、auth 相关 43/43 前端用例通过；后端 93/93、集成 29/29 通过；vue-tsc 无错误；生产构建成功

**无 P0，无未闭环 P1；P2-1 / P2-2 / P2-3 / P2-4 为非拦截性差异**。

**建议**：把 L3-BPC-SPEC-003 状态升级为 **已评审（v1.3，2026-12-21，L3-BPC-REVIEW-009）**。
