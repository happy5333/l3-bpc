# L3-BPC-SPEC-005 角色权限配置

- 关联需求：L3-BPC-REQ-004 系统管理 v1.1、L3-BPC-REQ-005 角色权限配置 v1.0
- UI/交互依据：`demo/权限配置抽屉-原型-v5.html`
- 前置依赖：L3-BPC-SPEC-001 用户注册 v1.15；L3-BPC-SPEC-004 系统管理 v1.3（已补齐，含 `roles/user_roles/organizations/audit_logs`、租户上下文、`requirePermission` 与附录 A 权限码清单）
- 状态：**已评审**（2026-12-18 用户确认「规格通过」）
- 版本：v1.7
- 日期：2026-12-18
- 技术栈：Vue 3 + TypeScript + Pinia + Element Plus；Node.js 22 + Express + mysql2/promise + zod；MySQL 8.0
- 文档约束：本文及前置规格未评审通过前，禁止进入业务编码、数据库迁移或锁文件变更。

---

## 一、目标与范围

### 1.1 目标

在角色上下文中提供一个统一的「配置权限」抽屉，完成以下能力的**配置、持久化、展示和按角色读取**：

1. 功能权限：按「模块 → 菜单 → 操作」维护操作权限码。
2. 字段权限：按「菜单 × 字段」维护查看、脱敏、编辑、导出能力及联动约束。
3. 数据范围：维护基础范围、未配置维度默认策略、业务维度包含/排除规则和值选择。
4. 整抽屉一次性保存，保证功能、字段、基础范围与维度规则原子生效。
5. 通过版本号防止并发覆盖，通过同事务审计保证配置变更可追溯。
6. 权限目录、字段目录和维度目录使用稳定编码，不将显示名称作为关联键。

### 1.2 本期实施范围（评审通过后）

- 权限目录、字段目录、业务维度及维度值的后端只读目录接口。
- 指定角色完整配置的读取与整体保存接口。
- 抽屉双主 Tab、功能/字段子 Tab、菜单导航、搜索筛选、字段联动、维度选择、跨页全选、重置与保存。
- 配置聚合表、目录表及种子数据迁移设计。
- 内置角色保护、超级管理员只读、租户校验、敏感操作限流、审计写入。
- 接口鉴权按 §6.3 第一阶段规则执行（`super_admin` 显式例外 + 仅单角色按角色权限放行 + 多角色且无 `super_admin` fail closed），不做任何多角色合并；第一阶段端到端验收以 `super_admin` 为主。

### 1.3 明确不在本期实施

- 角色新增、编辑、删除、启停用，用户分配角色；这些属于 L3-BPC-REQ-004 基础模块。
- 菜单、操作、字段、业务维度及维度值的维护界面；本期只提供受控目录和种子。
- 用户级权限覆盖、临时授权、权限申请、审批和定期复核。
- 自定义脱敏模板；本期只保存 `canMask` 布尔能力。
- 审计日志查询/导出界面；本期只写入审计。
- **业务查询的行级强制过滤**：Q-1、Q-2 未裁决前严禁实现，也不得在通用 repository 中自行拼接基础范围或维度条件。
- **多角色功能、字段、数据范围的最终合并算法**：本期接口只表达目标角色的原始配置，不输出虚构的合并结果。
- 「仅本人」在业务表中的创建人/负责人/经手人识别：Q-4 未裁决前只存储和展示 `self`，不生成查询条件。
- 将原型中 `checked` 的演示值直接视为生产角色授权矩阵。

### 1.4 阻断声明

| 阻断项 | 本期可以做 | 严禁做 | 解除条件 |
| --- | --- | --- | --- |
| Q-1 跨范围/跨维度组合 | 保存、展示、返回 `baseScope`、默认策略和规则表达式 | 推导 AND/OR、默认排除的最终可见集合、生成业务 SQL | L3-BPC-REQ-005 对 Q-1 形成书面裁决并修订对应业务 REQ/SPEC |
| Q-2 多角色合并 | 返回每个目标角色各自的授权配置；按 §6.3 执行单角色判定与 `super_admin` 例外（二者均不属于合并算法） | 自行确定并集/交集、拒绝优先、脱敏优先或角色优先级 | L3-BPC-REQ-005 对 Q-2 形成书面裁决并修订授权规格 |
| Q-4 仅本人口径 | 存储和展示 `self` | 固定映射到 `created_by`、`owner_id` 或 `handler_id` | 业务 REQ 明确各业务对象口径 |
| L3-BPC-SPEC-004 未评审 | 按 L3-BPC-SPEC-004 v1.0 的所有权与最小契约设计本模块 | 在 L3-BPC-SPEC-004 评审通过前进入编码 | L3-BPC-SPEC-004 评审通过并完成接口/表所有权对齐 |

---

## 二、现状与实现差距

### 2.1 已核实的现有能力

| 区域 | 当前源码事实 | 可复用内容 |
| --- | --- | --- |
| 数据库 | 已有 `users`、`refresh_tokens`；`users` 当前只有 id/email/password_hash/时间字段 | 复用用户主键和既有迁移追加方式 |
| 认证 | Bearer JWT，payload 只有 `sub`、`email`、`iat`、`exp`；`req.auth = { userId, email }` | 复用 `authenticate`，不把权限塞入 JWT |
| 当前用户 | `GET /api/auth/me` 只返回 id/email/createdAt | 保留旧字段；角色扩展由 L3-BPC-SPEC-004 负责 |
| 后端工程 | Express、mysql2 连接池、`withTransaction`、zod、统一错误中间件、pino、helmet、限流 | 复用分层、事务、日志和响应规范 |
| 前端认证 | Pinia auth store；`UserProfile.role?: 'approver' \| 'submitter'` 仅为 Dashboard mock 接缝 | 保留该可选字段，不把它当作完整 RBAC |
| 前端导航 | 当前 `client/src` 只有工作台和业务占位导航，未找到系统管理页面源码 | 复用路由懒加载、应用页签、i18n 和 API 封装模式 |
| 原型 | 静态 HTML/CSS/JavaScript 和内嵌 JSON；保存只打印控制台 | 只复用交互和信息架构，不复用为正式技术实现 |

### 2.2 当前不存在、不得虚构的能力

- 没有角色、用户角色、权限码、字段权限、组织、租户、业务维度或审计表。
- 没有 `requirePermission`、租户上下文中间件或角色权限 repository/service。
- 没有 `/api/system/**` 后端路由。
- 没有可供前端消费的正式权限目录 API；原型权限码和维度值仅是演示数据。
- L3-BPC-SPEC-004 系统管理 v1.3 已补齐 `roles/user_roles/organizations/audit_logs`、租户上下文、`requirePermission` 与附录 A 权限码清单；角色列表、组织树、审计表与模块/菜单/操作码的所有权以该规格为准，其评审通过前本规格仍禁止编码。
- `client/dist` 是构建产物，不作为业务源码或现成功能依据，本规格不根据其中可能存在的旧页面推断能力。

### 2.3 主要差距与解决方向

| 差距 | 本规格方案 |
| --- | --- |
| 无角色配置聚合 | 以角色为聚合根，功能/字段/维度子表整体替换 |
| 无稳定字段标识 | 新增 `menuCode + fieldCode`，禁止用原型中文 label 关联 |
| 无维度值稳定标识 | 新增 `dimensionCode + valueCode`，显示 label 与关联键分离 |
| 无并发控制 | `roles.config_version` + `expectedVersion` + 角色行锁 |
| 保存可能跨多表 | 单事务替换子表、更新聚合版本并追加审计 |
| 无租户隔离 | 所有新表含 `tenant_id`，服务端上下文注入，租户感知 FK/查询 |
| 全选可能造成无上限加载 | 使用 `explicit / all / all_except` 选择表达式，值列表仍按 5/10/20 分页 |
| 现有 JSON body 仅 10KB | 仅配置保存路由使用独立 256KB 上限，其他接口保持原限制 |

---

## 三、关键设计决策

1. **权限码即操作码**：沿用原型中已出现的 `role:read`、`role:assign-perm`、`user:read` 等作为候选稳定权限码；`system.roles` 等作为菜单码。它们目前不是既有后端能力，必须通过迁移种子创建后才能使用。
2. **菜单不另设可授权行**：菜单入口由菜单下至少一个已授权操作派生；字段权限和数据范围不反向生成菜单或操作权限。
3. **目标角色原始配置与有效权限分离**：本规格 API 返回目标角色自己的配置，不计算用户多角色有效权限。
4. **JWT 不携带权限**：避免权限调整必须重新登录。后续鉴权每次读取数据库，或使用可由角色版本失效的缓存；第一阶段不新增缓存。
5. **整体替换而非局部 patch**：请求体包含整个抽屉当前授权结果；空数组表示对应分类清空，未提交任何局部 Tab 的简化载荷。
6. **默认拒绝**：功能操作未授权即拒绝；字段没有授权记录时查看/脱敏/编辑/导出均为 false。超级管理员是 L3-BPC-REQ-004 明确例外。
7. **内置角色分级保护**：所有内置角色不可改编码和基础范围；`super_admin` 整份配置只读，其他内置角色可调整操作、字段、默认策略与维度规则。
8. **维度全选采用表达式**：避免为了全选把全部值加载到浏览器；该表达式仅描述配置选择，不是业务查询过滤算法。
9. **不引入新中间件或框架**：沿用现有 Express/MySQL/Vue/Element Plus，避免为单一抽屉引入独立权限引擎或图数据库。

---

## 四、领域模型与核心规则

### 4.1 领域对象

```text
RolePermissionConfig {
  role: RoleSummary
  version: number
  functionPermissions: PermissionCode[]
  fieldPermissions: FieldGrant[]
  dataScope: {
    baseScope: 'self' | 'org' | 'subtree' | 'all'
    defaultDimensionPolicy: 'include' | 'exclude'
    dimensions: DimensionRule[]
  }
}

FieldGrant {
  menuCode: string
  fieldCode: string
  canView: boolean
  canMask: boolean
  canEdit: boolean
  canExport: boolean
}

DimensionRule {
  dimensionCode: string
  operator: 'include' | 'exclude'
  selection:
    | { mode: 'explicit', valueCodes: string[] }
    | { mode: 'all', valueCodes: [] }
    | { mode: 'all_except', valueCodes: string[] }
}
```

### 4.2 功能权限规则

- 保存数组只包含已授权操作码，不保存 false 项。
- 操作码必须属于当前租户启用目录，且能唯一映射到一个菜单。
- 同一操作码重复出现视为参数错误，不静默去重。
- 某菜单授权数大于 0 时，该菜单为「已授权」；全部操作取消后为「未授权」。
- 表头全选只作用于当前菜单全部操作；半选由 `0 < granted < total` 派生。
- 操作授权不自动补齐任何字段授权；字段授权也不自动补齐操作授权。

### 4.3 字段权限规则

- 字段由 `menuCode + fieldCode` 唯一定位。
- 仅保存至少一项为 true 的字段；全 false 等价于无记录。请求中不应出现全 false 项，前端必须省略，服务端收到后拒绝且不写库。
- `canView = false` 时，其余三项必须全部为 false。
- 开启 `canMask/canEdit/canExport` 任一项时，`canView` 必须为 true。
- `canMask` 与 `canEdit` 互斥，任何单项或批量路径均不得同时为 true。
- `canMask = true` 表示查看和导出时使用后续业务模块确定的脱敏能力；不表示可编辑明文。
- `canExport = true` 不脱离操作权限单独生效；业务导出接口还必须要求相应导出操作码。
- 字段表头批量操作只作用于当前搜索/筛选结果；未开启查看的字段不得被批量开启其他能力。
- 菜单没有字段目录时返回空数组并显示空态，不能将「无目录」解释为「所有字段默认可查看」。

### 4.4 基础范围与默认策略

| 角色类型 | baseScope 初始值 | 是否可改 | defaultDimensionPolicy 初始值 |
| --- | --- | --- | --- |
| `super_admin` | `all` | 否，整份配置只读 | `include` |
| `budget_admin` | `all` | 否 | `include` |
| `approver` | `subtree` | 否 | `include` |
| `submitter` | `self` | 否 | `include` |
| 新建自定义角色 | `self`（最小权限初始值，待评审确认） | 是 | `include`（沿用原型默认，待评审确认） |

- 四值仅为配置语义：`self`、`org`、`subtree`、`all`；`all` 仍受租户边界限制。
- 四个选项的说明文案固定，i18n key 为 `permissionCatalog.baseScope.{self|org|subtree|all}.hint`，正文见原型「数据范围」Tab；本期不追加权限推导说明，避免与 Q-1 未裁决的行级规则冲突。
- 默认策略只用于保存和未配置维度徽标展示；Q-1 前不得推导最终业务可见性。
- 自定义角色的功能、字段和维度规则初始均为空。
- `super_admin` 的读取结果可由目录派生全部操作和字段：字段固定表达为 `canView=true, canMask=false, canEdit=true, canExport=true`，避免违反互斥约束；无需为每个目录项持久化授权行。

### 4.5 业务维度选择规则

- 至少有一个有效选中值的维度才是已配置维度；否则删除规则行，由角色级默认策略展示。
- `operator=include/exclude` 只保存原型要求的包含/排除意图，不定义多个维度间如何组合。
- `selection.mode`：
  - `explicit`：`valueCodes` 是已选值。
  - `all`：选择该维度当前全部启用值，`valueCodes` 必须为空。
  - `all_except`：选择当前全部启用值，但排除 `valueCodes` 中的例外值。
- 前端对任意值计算选中态：`explicit` 看是否包含；`all` 恒为选中；`all_except` 看是否不在例外集合。
- `all/all_except` 是对启用目录值的动态选择表达式；字典新增值会按表达式纳入，停用值不计入。该语义需在评审中确认，且在未来启用业务过滤前再次复核。
- 保存时服务端计算有效选中数；结果为 0 的维度请求返回参数错误，前端应改为不提交该维度。
- `all_except` 无例外时规范化为 `all`。
- 维度列表不分页；值列表默认 5 条/页，支持 5/10/20，选择跨页保留。
- 全局维度搜索命中维度名或任一值名时返回该维度及 `matchedBy`；值列表仍按原分页加载，不高亮未返回的整库数据。

---

## 五、前端组件与状态设计

### 5.1 目录与职责

以下为评审通过后的计划落点，不代表当前文件已经存在：

```text
client/src/
├── api/system/
│   ├── role-permissions.ts          # 配置读取/整体保存及 TS 契约
│   └── permission-catalog.ts        # 操作/字段/维度目录与值分页
├── stores/
│   └── role-permission.ts           # 当前打开角色的 baseline/draft/ui/saving 状态
├── types/
│   └── role-permission.ts           # API 与领域类型
├── utils/
│   └── role-permission.ts           # 纯函数：字段联动、统计、规范化、选择表达式
└── views/system/roles/
    ├── RoleManagementView.vue       # L3-BPC-SPEC-004 所有，本规格只接入“权限”操作
    └── permission/
        ├── RolePermissionDrawer.vue
        ├── PermissionAssignmentPanel.vue
        ├── MenuNavigator.vue
        ├── FunctionPermissionTable.vue
        ├── FieldPermissionTable.vue
        ├── DataScopePanel.vue
        ├── DimensionAccordion.vue
        └── DimensionValueList.vue
```

实施时文件数可能超过 10 个，应按“后端契约与存储、前端抽屉、联调审计”分任务提交；每个任务开始前说明范围，不在单次改动中无说明地跨全部文件。

### 5.2 组件边界

- `RolePermissionDrawer.vue`：`el-drawer`，桌面宽 800px、`max-width: 100vw`，承载标题、主 Tab、底部按钮和加载/错误态。
- `PermissionAssignmentPanel.vue`：左侧模块/菜单导航与右侧功能/字段子 Tab。
- `MenuNavigator.vue`：模块选择、菜单搜索、全部/已授权/未授权筛选及授权计数。
- `FunctionPermissionTable.vue`：当前菜单操作、全选/半选和统计。
- `FieldPermissionTable.vue`：字段搜索筛选、四列复选框、批量操作和空态。
- `DataScopePanel.vue`：基础范围、默认策略与维度区域。
- `DimensionAccordion.vue`：维度搜索、筛选、徽标、手风琴和操作符。
- `DimensionValueList.vue`：单列值列表、全选/半选、选中计数与分页。
- 通用组件只接收 props 并 emit 事件，不直接调用 API，不读取具体业务 store。
- 页面级容器/store 负责 API、错误处理和业务编排；工具函数不得依赖 Vue、Element Plus 或全局状态。

### 5.3 Element Plus 映射与可访问性

- 使用 `el-tabs`、`el-select`、`el-input`、`el-table`、`el-checkbox`、`el-radio-group`、`el-switch`、`el-collapse`、`el-pagination`、`el-empty`、`el-message`。
- 所有复选框保留可读 label；半选同时提供统计文本，不仅靠颜色。
- 抽屉打开后焦点进入标题后的第一个可操作控件；关闭后焦点回到角色列表「权限」按钮。
- 搜索高亮通过拆分文本节点和 `<mark>` 实现，不使用未净化 `v-html`。
- 窄视口下左侧导航可折叠为模块/菜单两级选择器，配置草稿不因布局变化而重建。
- 所有列表分页器统一左对齐（容器 `justify-content: flex-start`），与原型一致，不使用 `el-pagination` 默认右对齐。

### 5.4 Store 状态

```ts
interface RolePermissionState {
  activeRoleId: string | null
  baseline: RolePermissionConfig | null
  draft: RolePermissionConfig | null
  catalog: PermissionCatalog | null
  dimensions: DimensionSummary[]
  ui: {
    mainTab: 'permission' | 'scope'
    subTab: 'function' | 'field'
    moduleCode: string
    menuCode: string
    menuKeyword: string
    menuFilter: 'all' | 'granted' | 'unauthorized'
    fieldKeyword: string
    fieldFilter: 'all' | 'granted' | 'unauthorized'
    dimensionKeyword: string
    dimensionFilter: 'all' | 'configured' | 'unconfigured'
    expandedDimensions: string[]
    valuePages: Record<string, { page: number; pageSize: 5 | 10 | 20 }>
  }
  loading: boolean
  saving: boolean
  loadError: string | null
}
```

- `baseline` 是本次打开时的服务端快照；`draft` 是跨所有 Tab 共享的唯一草稿。
- `dirty` 由规范化后的 `baseline` 与 `draft` 深度比较派生，不靠各控件零散设置布尔值。
- 搜索、筛选、Tab、展开、分页只修改 `ui`，不会修改 `draft`，因此不会产生未保存状态。
- 模块切换选择新模块首个菜单并清空菜单搜索；其他草稿保持不变。
- 重置：深拷贝 `baseline` 到 `draft`，恢复原始 `version`，清空全部搜索筛选和分页 UI。
- 保存成功：以响应中的规范化配置同时替换 `baseline/draft`，更新版本并清除 dirty。
- 保存失败：保留 `draft` 和 dirty；版本冲突不得静默覆盖，提示用户选择「重新加载最新配置」或「继续保留当前草稿」。
- 保存中禁用保存按钮，不自动重放 PUT；网络超时时先重新 GET 判断实际版本，避免重复写。
- 抽屉关闭后调用 store 的 `reset()`（Pinia setup store 不提供 `$reset`，沿用项目既有显式 `reset()` 约定），不在 localStorage/sessionStorage 持久化权限草稿。
- Q-3 未裁决前，关闭二次确认作为独立可配置策略，不在组件中写死为最终产品规则；前端实施前需确认默认行为。

### 5.5 打开与保存流程

1. 角色列表发射 `open-permission(roleId)`；无 `role:assign-perm` 能力不显示入口，但后端仍是最终安全边界。
2. 并行请求权限目录、角色配置、维度摘要；任一关键请求失败则抽屉显示可重试错误态，不展示旧角色草稿。
3. 展开维度时才请求该维度值页；搜索命中时自动展开匹配维度，但不一次性请求所有值。
4. 所有控件只修改当前角色 `draft`。
5. 保存时提交完整 `draft + expectedVersion`；不得只提交当前 Tab。
6. 保存后，L3-BPC-SPEC-004 的认证/导航刷新机制可重新拉取当前用户原始角色能力；后端下一次请求不得依赖旧 JWT 权限。

---

## 六、后端分层设计

### 6.1 架构与依赖方向

```mermaid
flowchart LR
  R[routes/system] --> C[controllers]
  C --> S[services]
  S --> RE[repositories]
  RE --> DB[(MySQL 8.0)]
  S --> M[models 常量/领域类型]
  R --> MW[authenticate / tenantContext / requirePermission / validateRequest]
  S --> AU[AuditService]
  AU --> AR[audit.repository]
  AR --> DB
```

- 依赖只能 `routes → controllers → services → repositories`。
- controller 不得访问 repository 或拼接 SQL；service 不得读取 `req/res`、设置 HTTP 状态码。
- repository 只执行参数化 SQL 并映射领域对象，不决定内置角色保护、版本冲突或字段互斥。
- 共享常量、纯 diff/规范化函数不得反向引用业务 service。

### 6.2 计划文件与职责

| 层 | 计划文件 | 职责 |
| --- | --- | --- |
| routes | `routes/system/role-permission.routes.js` | 配置 GET/PUT，一行一条路由，挂载认证、权限、限流和校验 |
| routes | `routes/system/permission-catalog.routes.js` | 权限目录、维度摘要、维度值分页映射 |
| controllers | `controllers/system/role-permission.controller.js` | 提取 roleId、expectedVersion 和上下文，格式化统一响应 |
| controllers | `controllers/system/permission-catalog.controller.js` | 目录/维度查询请求编排 |
| services | `services/system/role-permission-config.service.js` | 聚合读取、整体保存、保护规则、事务边界、版本控制和审计编排 |
| services | `services/system/permission-catalog.service.js` | 目录可用性与领域映射 |
| services | `services/system/dimension.service.js` | 维度搜索、分页和选择有效性校验 |
| repositories | `repositories/role.repository.js` | L3-BPC-SPEC-004 提供；增加租户内读取、FOR UPDATE、范围/默认策略/版本更新方法 |
| repositories | `repositories/permission-catalog.repository.js` | 模块/菜单/操作/字段目录查询与批量编码解析 |
| repositories | `repositories/role-action-permission.repository.js` | 读取、删除、批量插入角色操作授权 |
| repositories | `repositories/role-field-permission.repository.js` | 读取、删除、批量插入角色字段授权 |
| repositories | `repositories/dimension.repository.js` | 维度/值目录、搜索、计数和分页 |
| repositories | `repositories/role-dimension-rule.repository.js` | 维度规则与值表达式读写 |
| repositories | `repositories/audit.repository.js` | L3-BPC-SPEC-004 提供；同事务追加审计 |
| schemas | `schemas/system/role-permission.schema.js` | params/body zod strict 校验与跨字段校验 |
| schemas | `schemas/system/dimension.schema.js` | query/params 分页与搜索校验 |
| models | `models/role-permission.constants.js` | BaseScope、Operator、SelectionMode、角色保护常量 |
| utils | `utils/role-config-diff.js` | 纯函数规范化、排序和审计差异计算 |

`container.js` 负责构造 service 并注入 repository、`withTransaction` 和审计服务，避免模块间循环依赖。

### 6.3 中间件要求

- `authenticate`：复用现有 JWT 验签，不增加权限 claim。
- `tenantContext`：由 L3-BPC-SPEC-004 提供，根据认证用户的服务端用户记录确定 `tenantId`；禁止从 body/query/header 接受前端指定租户。
- `requirePermission('role:assign-perm')`：保护本规格全部接口。`role:read` 只允许角色列表读取，不能代替配置权限。
- **第一阶段授权判定（Q-2 裁决前唯一允许的实现）**：
  1. 只统计 `status='enabled'` 的角色；启用角色集合为空 → 403/1008。
  2. 集合中存在 `code='super_admin'` 且 `is_built_in=1` 的角色 → 放行。这是 L3-BPC-REQ-004 的显式例外，不等于"任一角色有即可"。
  3. 集合恰好只有 1 个角色，且该角色含所需权限码 → 放行；不含 → 403/1008。
  4. 其余情况（多角色且无 `super_admin`，无论各角色分别是否含该权限）→ 403/1008，并写安全失败审计；不计算并集、交集、拒绝优先或角色优先级。
  5. 拒绝与放行均读取数据库当前配置，不写入也不依赖 JWT claim。
- 该规则只服务第一阶段验收；Q-2 裁决后仅替换判定实现，不改接口契约。任何业务模块不得复制或另写一套判定，只能调用同一个 `requirePermission`。
- `validateRequest`：扩展现有仅校验 body 的能力，分别替换 `req.params`、`req.query`、`req.body` 为 zod 解析结果，schema 默认 `.strict()`。
- 保存 PUT 独立限流：单 IP 10 次/分钟，并叠加全局 API 限流。
- 非 GET 请求复用 `origin-check` 的同源/白名单策略，不能因路径不是 `/api/auth` 而省略。

---

## 七、完整 API 契约

### 7.1 通用约定

- Base URL：`/api`；所有接口必须携带有效 Bearer access token。
- 所有响应统一 `{ code, message, data }`，成功 `code=0`、`message="ok"`。
- 时间字段为 ISO 8601 UTC 字符串；数据库 DATETIME 按 UTC 存储。
- BIGINT 的角色 ID 在 JSON 中使用十进制字符串，避免 JavaScript 精度丢失。
- 编码只包含小写字母、数字、下划线、点、冒号和连字符；单段长度 1–100，trim 后校验。
- 目录接口和配置接口均要求 `role:assign-perm`。
- 角色不存在或不属于当前租户统一返回 404，避免泄露其他租户角色是否存在。

### 7.2 获取权限目录

`GET /api/system/permission-catalog`

请求参数：无。

成功 `200`：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "modules": [
      {
        "code": "system",
        "nameKey": "permissionCatalog.module.system",
        "menus": [
          {
            "code": "system.roles",
            "nameKey": "permissionCatalog.menu.systemRoles",
            "actions": [
              { "code": "role:read", "nameKey": "permissionCatalog.action.roleRead" },
              { "code": "role:assign-perm", "nameKey": "permissionCatalog.action.roleAssignPerm" }
            ],
            "fields": [
              { "code": "name", "nameKey": "permissionCatalog.field.roleName" },
              { "code": "code", "nameKey": "permissionCatalog.field.roleCode" }
            ]
          }
        ]
      }
    ]
  }
}
```

- 只返回当前租户启用目录，按 `sort_order` 后按 code 稳定排序。
- 不做分页；目录是受控小集合，种子必须限制规模。目录维护、停用和历史版本不在本期。

### 7.3 获取角色完整权限配置

`GET /api/system/roles/:roleId/permission-config`

路径参数：`roleId` 为不含前导零的正整数十进制字符串。

成功 `200`：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "role": {
      "id": "2",
      "name": "预算管理员",
      "code": "budget_admin",
      "isBuiltIn": true,
      "status": "enabled",
      "readOnly": false,
      "baseScopeLocked": true
    },
    "version": 3,
    "functionPermissions": ["role:read", "role:assign-perm"],
    "fieldPermissions": [
      {
        "menuCode": "system.roles",
        "fieldCode": "name",
        "canView": true,
        "canMask": false,
        "canEdit": true,
        "canExport": true
      }
    ],
    "dataScope": {
      "baseScope": "all",
      "defaultDimensionPolicy": "include",
      "dimensions": [
        {
          "dimensionCode": "region",
          "operator": "include",
          "selection": { "mode": "explicit", "valueCodes": ["east", "north"] }
        }
      ]
    }
  }
}
```

- `super_admin` 返回 `readOnly=true`、`baseScopeLocked=true` 和派生的完整配置。
- 其他内置角色 `baseScopeLocked=true`；自定义角色两者均 false（`readOnly` 还可能因上游权限策略为 true）。
- 返回的是目标角色配置，不是当前登录用户的多角色合并权限。
- v1.5 增量字段 `disabledReferences`（不改变既有结构，纯追加）：`{ functionCodes: string[], fieldRefs: {menuCode,fieldCode}[], dimensionCodes: string[], valueRefs: {dimensionCode,valueCode}[] }`，列出该角色已引用但目录已停用的项；空对象或空数组表示无停用引用。前端据此渲染停用态，保存时原样回传。

### 7.4 获取维度摘要

`GET /api/system/dimensions?keyword=华东`

Query：

| 字段 | 规则 | 默认 |
| --- | --- | --- |
| `keyword` | 可选，trim，0–100 字符 | 空 |

成功 `200`：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "dimensions": [
      {
        "code": "region",
        "nameKey": "permissionCatalog.dimension.region",
        "valueCount": 7,
        "matchedBy": "value"
      }
    ]
  }
}
```

- `matchedBy` 枚举：`name | value | both | none`；无关键字时为 `none`。
- 维度列表本身不分页；已配置/未配置筛选由前端基于当前 draft 完成，保证未保存修改即时反映。
- 搜索只返回摘要，不返回全量值列表。

### 7.5 获取维度值分页

`GET /api/system/dimensions/:dimensionCode/values?page=1&pageSize=5`

| 参数 | 规则 |
| --- | --- |
| `dimensionCode` | 当前租户启用维度编码 |
| `page` | 正整数，默认 1 |
| `pageSize` | 枚举 5/10/20，默认 5；维度值属选择器列表，显式豁免项目规范「列表默认 20」，上限仍为 20 |

成功 `200`：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "dimensionCode": "region",
    "items": [{ "code": "east", "label": "华东区" }],
    "page": 1,
    "pageSize": 5,
    "total": 7
  }
}
```

- 页码超出范围返回空 `items` 和真实 `total`，不自动改页；前端收到后可回到最后有效页。
- 排序使用 `sort_order, code`；禁止拼接动态 ORDER BY。

### 7.6 整体保存角色权限配置

`PUT /api/system/roles/:roleId/permission-config`

- Content-Type：`application/json`。
- 独立 body 上限 256KB；超限返回 413/1207。
- **挂载顺序（硬约束）**：`app.js` 必须先在本条 PUT 路由上注册 `express.json({ limit: '256kb' })`，再注册全局 `express.json({ limit: '10kb' })`。`express.json` 对已置位 `req._body` 的请求直接跳过，顺序颠倒时全局 10KB 解析器会先消费请求体并返回 413，保存接口将 100% 不可用。路由级解析器只挂本路由，禁止顺带放大其他接口。
- 独立限流：单 IP 10 次/分钟。
- 请求必须为完整替换结果，不支持 JSON Patch。

请求体：

```json
{
  "expectedVersion": 3,
  "functionPermissions": ["role:read", "role:assign-perm"],
  "fieldPermissions": [
    {
      "menuCode": "system.roles",
      "fieldCode": "name",
      "canView": true,
      "canMask": false,
      "canEdit": true,
      "canExport": true
    }
  ],
  "dataScope": {
    "baseScope": "all",
    "defaultDimensionPolicy": "include",
    "dimensions": [
      {
        "dimensionCode": "region",
        "operator": "include",
        "selection": { "mode": "all_except", "valueCodes": ["southwest"] }
      }
    ]
  }
}
```

Zod 与业务校验：

| 字段 | 校验 |
| --- | --- |
| body | `.strict()`，拒绝未知键和原型污染键 |
| `expectedVersion` | 整数，1 到 4294967295；实际初始版本为 1 |
| `functionPermissions` | **必填**，允许 `[]`（表示清空全部操作授权）；最多 500 个，编码唯一；必须在当前租户目录中；缺失或 `null` 返回 400/1001 |
| `fieldPermissions` | **必填**，允许 `[]`；最多 2000 条，`menuCode+fieldCode` 唯一；满足 §4.3 全部约束；缺失或 `null` 返回 400/1001 |
| `dimensions` | **必填**，允许 `[]`；最多 100 条，`dimensionCode` 唯一；不得提交有效空集合；缺失或 `null` 返回 400/1001 |
| `valueCodes` | 每条维度最多 5000 个且唯一；必须属于该维度和当前租户 |
| `dataScope` | 四值基础范围、include/exclude 默认策略均为必填 |
| 内置角色 | `super_admin` 全部拒绝修改；其他内置角色的 baseScope 必须与现值一致 |
| 引用校验 | 操作、字段、维度、值均须启用且属于当前租户；跨租户与未知编码同样返回资源无效 |

- 三组数组（`functionPermissions`、`fieldPermissions`、`dataScope.dimensions`）一律必填，`[]` 是合法值。严禁实现为「可选字段 + 默认空数组」——那会让前端漏传变成静默清空授权且返回成功。
- 目录停用后的读写语义：① 目录接口（§7.3～§7.5）只返回启用项；② 配置 GET 通过 `disabledReferences`（§7.2）返回该角色**已引用**的停用项，前端渲染停用态、复选框只读，保证读取结果可原样回传；③ 保存时停用项一律「保留原状」：请求缺失则保留既有行，请求试图新增或移除则 400/1205；④ 停用项不计入授权计数与脏检查，避免用户被迫处理；⑤ 目录重新启用后自动恢复可见与可编辑，无需数据迁移。

成功 `200`：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "changed": true,
    "savedAt": "2026-12-17T10:00:00.000Z",
    "config": {
      "role": {
        "id": "2",
        "name": "预算管理员",
        "code": "budget_admin",
        "isBuiltIn": true,
        "status": "enabled",
        "readOnly": false,
        "baseScopeLocked": true
      },
      "version": 4,
      "functionPermissions": ["role:read", "role:assign-perm"],
      "fieldPermissions": [
        {
          "menuCode": "system.roles",
          "fieldCode": "name",
          "canView": true,
          "canMask": false,
          "canEdit": true,
          "canExport": true
        }
      ],
      "dataScope": {
        "baseScope": "all",
        "defaultDimensionPolicy": "include",
        "dimensions": [
          {
            "dimensionCode": "region",
            "operator": "include",
            "selection": { "mode": "all_except", "valueCodes": ["southwest"] }
          }
        ]
      }
    }
  }
}
```

- 响应返回保存后的完整规范化配置，前端无需再以可能不一致的本地顺序作为新快照。
- 规范化后无变化：`changed=false`、版本不增加、不重复写授权子表和成功审计；响应仍为 200 + 完整配置，`savedAt` 取角色行 `updated_at`（未变则沿用旧值），不得返回 409。
- 任一校验、写入或审计失败：不产生部分配置。

### 7.7 错误契约

保留 L3-BPC-SPEC-001 已有码，并新增以下业务码；`data` 除特别说明外均为 `null`。

| HTTP | code | 常量/场景 | message 示例 |
| --- | --- | --- | --- |
| 400 | 1001 | zod 结构、枚举、字段联动或分页参数错误 | 字段权限组合不合法 |
| 400 | 1205 | `PERMISSION_RESOURCE_INVALID`，操作/字段/维度/值无效 | 权限目录项无效或已停用 |
| 400 | 1206 | `DIMENSION_SELECTION_INVALID`，有效选择为空等 | 维度至少需要选择一个有效值 |
| 401 | 1007 | 未认证/token 无效 | 访问令牌无效或已过期 |
| 403 | 1008 | 无 `role:assign-perm`、多角色且无 `super_admin`（§6.3）、Origin 被拒绝 | 没有角色权限配置能力 |
| 404 | 1004 | 角色在当前租户不存在 | 角色不存在 |
| 404 | 1208 | `DIMENSION_NOT_FOUND`，维度编码不存在、已停用或跨租户 | 维度不存在或已停用 |
| 404 | 1009 | 路由不存在 | 接口不存在 |
| 409 | 1202 | `ROLE_CONFIG_VERSION_CONFLICT` | 配置已被他人修改，请重新加载 |
| 409 | 1203 | `ROLE_CONFIG_IMMUTABLE` | 超级管理员权限配置不可修改 |
| 409 | 1204 | `BUILTIN_SCOPE_IMMUTABLE` | 内置角色基础数据范围不可修改 |
| 413 | 1207 | `PAYLOAD_TOO_LARGE`，保存请求超过 256KB | 请求体过大，请减少单次配置内容 |
| 429 | 1003 | 全局限流或保存独立限流 | 请求过于频繁，请稍后再试 |
| 500 | 5000 | 未处理程序错误；不暴露 SQL/堆栈 | 服务异常，请稍后再试 |

错误中间件需为新码补充 HTTP 映射，并显式处理 `entity.too.large`；不得在 service 中返回 HTTP 响应。

### 7.8 与 `/api/auth/me` 的边界

- 本规格不直接修改 L3-BPC-SPEC-001 的 `/api/auth/me` 契约；角色和权限扩展由 L3-BPC-SPEC-004 统一设计，避免两份规格冲突。
- 若 L3-BPC-SPEC-004 增加角色信息，应优先返回 `roles` 和按角色分组的能力；Q-2 前不得增加声称代表所有角色最终合并结果的字段。
- 现有 `UserProfile.role?: 'approver' | 'submitter'` 保持兼容，仅服务 Dashboard mock；不得把 `super_admin` 等强行压入该单值字段替代多角色模型。

---

## 八、MySQL 数据模型

### 8.1 表所有权与最小依赖

| 表 | 所有者 | 本规格关系 |
| --- | --- | --- |
| `users` | L3-BPC-SPEC-001/L3-BPC-SPEC-004 | 既有；租户、状态、组织扩展不在本规格重复定义 |
| `roles` | L3-BPC-SPEC-004 | 本规格要求提供最小字段和配置版本，是聚合根 |
| `user_roles` | L3-BPC-SPEC-004 | 鉴权和关联用户数依赖；分配关系不在本规格维护 |
| `organizations` | L3-BPC-SPEC-004 | 仅未来 `org/subtree` 过滤依赖；本期配置保存不查询组织树 |
| `audit_logs` | L3-BPC-SPEC-004 | 本规格调用同事务追加接口 |
| 其余目录和授权表 | L3-BPC-SPEC-005 | 本规格新增 |

`roles` 最小契约：

| 字段 | 类型/约束 | 说明 |
| --- | --- | --- |
| `id` | BIGINT UNSIGNED PK AUTO_INCREMENT | 角色 ID |
| `tenant_id` | BIGINT UNSIGNED NOT NULL | 租户 ID |
| `code` | VARCHAR(50) NOT NULL | 租户内唯一，创建后不可改 |
| `name` | VARCHAR(100) NOT NULL | 角色名称 |
| `description` | VARCHAR(500) NOT NULL DEFAULT '' | 描述 |
| `is_built_in` | TINYINT(1) NOT NULL DEFAULT 0 | 内置标记 |
| `status` | VARCHAR(16) NOT NULL DEFAULT 'enabled' | enabled/disabled |
| `base_scope` | VARCHAR(16) NOT NULL | self/org/subtree/all |
| `default_dimension_policy` | VARCHAR(16) NOT NULL DEFAULT 'include' | 未配置维度默认策略 |
| `config_version` | INT UNSIGNED NOT NULL DEFAULT 1 | 乐观锁版本 |
| `created_at`,`updated_at` | DATETIME 规范默认值 | 审计时间 |

索引至少包含 `uk_roles_tenant_id_code (tenant_id, code)`、`uk_roles_tenant_id_id (tenant_id, id)`、`idx_roles_tenant_id_status (tenant_id, status)`。若 L3-BPC-SPEC-004 已建表但缺字段，只能追加新迁移，不能改历史脚本。

- CHECK（MySQL 8.0.16+ 生效，L3-BPC-SPEC-004 v1.2 已声明最低版本）：`status IN ('enabled','disabled')`、`base_scope IN ('self','org','subtree','all')`、`default_dimension_policy IN ('include','exclude')`。

### 8.2 权限目录表

所有表均为 InnoDB、utf8mb4/utf8mb4_general_ci，所有字段有 COMMENT，含规范 id/created_at/updated_at。

| 表 | 关键字段 | 唯一性与说明 |
| --- | --- | --- |
| `permission_modules` | tenant_id、code、name_key、sort_order、is_enabled | `uk_permission_modules_tenant_code(tenant_id,code)` |
| `permission_menus` | tenant_id、module_id、code、name_key、sort_order、is_enabled | 菜单码租户内唯一；另建 module 索引 |
| `permission_actions` | tenant_id、menu_id、code、name_key、sort_order、is_enabled | `code` 即操作权限码，租户内唯一 |
| `permission_fields` | tenant_id、menu_id、code、name_key、sort_order、is_enabled | `(tenant_id,menu_id,code)` 唯一 |

- `name_key` 最长 150；code 最长 100；sort_order 为 INT NOT NULL DEFAULT 0。
- 所有外键字段建立索引，单表索引不超过 5 个。
- 目录与角色授权关系通过内部 BIGINT ID 建 FK，对外 API 只暴露稳定 code。
- 组合外键前提：`permission_modules`、`permission_menus`、`permission_actions`、`permission_fields` 均须建 `uk_<表名>_tenant_id_id(tenant_id, id)`，否则 §8.3 的 `(tenant_id, 外键ID)` 组合外键无法创建（MySQL errno 1822）。

### 8.3 角色操作与字段授权表

`role_action_permissions`：

| 字段 | 类型/约束 |
| --- | --- |
| id、tenant_id、role_id、action_id | BIGINT UNSIGNED NOT NULL |
| created_at、updated_at | 规范时间字段 |

- 唯一索引 `(tenant_id, role_id, action_id)`；另建 `(tenant_id, action_id)` 查询索引。
- 一行只表示授权，不保存 denied 行。

`role_field_permissions`：

| 字段 | 类型/约束 |
| --- | --- |
| id、tenant_id、role_id、field_id | BIGINT UNSIGNED NOT NULL |
| can_view、can_mask、can_edit、can_export | TINYINT(1) NOT NULL DEFAULT 0 |
| created_at、updated_at | 规范时间字段 |

- 唯一索引 `(tenant_id, role_id, field_id)`。
- CHECK：四列至少一列为 1。
- CHECK：`can_view=1`，或 `can_mask/can_edit/can_export` 全为 0。
- CHECK：禁止 `can_mask=1 AND can_edit=1`。
- zod/service 仍需校验，数据库 CHECK 是最后防线，不能代替友好错误。

### 8.4 业务维度表

| 表 | 关键字段 | 约束/说明 |
| --- | --- | --- |
| `business_dimensions` | tenant_id、code、name_key、description_key、sort_order、is_enabled | `(tenant_id,code)` 唯一 |
| `business_dimension_values` | tenant_id、dimension_id、code、label、sort_order、is_enabled | `(tenant_id,dimension_id,code)` 唯一；label 最长 200，属业务数据 |
| `role_dimension_rules` | tenant_id、role_id、dimension_id、operator、selection_mode | `(tenant_id,role_id,dimension_id)` 唯一 |
| `role_dimension_rule_values` | tenant_id、rule_id、value_id | `(tenant_id,rule_id,value_id)` 唯一 |

- `operator`：include/exclude；`selection_mode`：explicit/all/all_except。
- `explicit` 时值行表示选中；`all_except` 时值行表示未选例外；`all` 时值表无行。
- 每个规则只有在有效选择数大于 0 时存在；清空维度即删除规则及其值行。
- FK 优先采用 `(tenant_id, 外键ID)` 组合引用带对应唯一索引的父表，防止跨租户关联。
- 角色删除级联契约：本规格必须提供 `repositories/role-permission-config.repository.js` 的 `removeByRoleId(conn, tenantId, roleId)`，在调用方传入的事务连接内删除功能权限、字段权限、维度规则与维度规则值四类子表数据；供 L3-BPC-SPEC-004 `DELETE /api/system/roles/:roleId` 同事务调用。未提供该方法时，RESTRICT 外键会使角色删除必然失败。
- service 必须额外验证值确属规则维度，不能仅依赖同租户 FK。
- `business_dimensions`、`business_dimension_values`、`role_dimension_rules` 同样需建 `uk_<表名>_tenant_id_id(tenant_id, id)`，供下级组合外键引用。
- 维度值 `label`（如「华东区」）属业务数据，不参与界面多语言；只有 `name_key`/`description_key` 走 i18n 字典。

### 8.5 审计最小结构

`audit_logs` 由 L3-BPC-SPEC-004 提供，至少包含：

```text
id, tenant_id, actor_user_id, actor_email_snapshot,
module, action, target_type, target_id, result,
before_json, after_json, diff_json,
ip, user_agent, trace_id, created_at, updated_at
```

- 本模块：`module='system.role'`、`action='role.permission.update'`。
- 审计 diff 使用权限码和维度码，不仅使用可能变化的内部 ID。
- 审计只追加，不提供 UPDATE/DELETE API；应用账号按部署规范限制权限。

---

## 九、迁移与兼容策略

### 9.1 迁移顺序

1. **前置迁移（L3-BPC-SPEC-004 迁移 004–010）**：补齐用户租户/状态、角色、用户角色、组织、审计和默认租户上下文；种子创建四个内置角色和引导管理员。表结构以 L3-BPC-SPEC-004 §5 为准。
2. **本规格结构迁移**：从 011 起编号（004–010 由 L3-BPC-SPEC-004 占用），新增权限目录、字段目录、维度目录和授权表，同时提供对应 down 脚本；不得占用或改写 001–010 历史迁移。
3. **目录种子迁移**：将评审确认的原型模块/菜单/操作/字段/维度/值转换为稳定编码。模块/菜单/操作码以 L3-BPC-SPEC-004 附录 A 为唯一来源，本规格只补充字段目录与业务维度目录；原型 label 进入 i18n 或业务 label，不作为外键。
4. **角色范围回填**：按 L3-BPC-REQ-004 写四个内置角色的 baseScope，默认策略按 §4.4；`config_version=1`。
5. **初始授权矩阵**：由 L3-BPC-SPEC-004/评审后的种子清单明确；不得直接把原型中的 `checked:true` 当作生产授权。

### 9.2 种子编码原则

- 复用原型已有操作码和菜单码，避免无必要改名，例如 `role:assign-perm`。
- 原型字段只有中文名，需评审补充稳定 fieldCode，如 `name`、`code`、`data_scope`；一旦发布不得随文案调整。
- 维度沿用 `region`、`product`、`customerLevel` 等语义时，数据库统一转换为 snake_case，例如 `customer_level`、`project_type`；API 以种子 code 为准。
- 维度值新增 `east`、`north` 等稳定 code，中文「华东区」只作 label。
- 业务模块尚未实现时，目录配置存在不代表相应业务 API 已存在或已接入运行时权限。

### 9.3 回滚

- up/down 必须在测试库验证，生产变更前备份。
- down 按依赖逆序删除本规格子表，再删除目录表；不得顺带删除 L3-BPC-SPEC-004 的角色、用户或组织表。
- 若本规格通过独立迁移给 `roles` 添加配置字段，down 只删除自己新增的字段和索引。
- 数据已产生后执行 down 会丢失配置，属于破坏性回滚；优先回滚应用版本并保留表，执行 down 需人工确认。
- 不修改既有 users/refresh token 语义，不修改 JWT 结构，因此旧认证客户端无需同步升级。

---

## 十、整体保存事务与并发策略

### 10.1 保存时序

```mermaid
sequenceDiagram
  participant UI as Vue Drawer
  participant API as Route/Controller
  participant S as RolePermissionConfigService
  participant R as Repositories
  participant DB as MySQL
  UI->>API: PUT 完整配置 + expectedVersion
  API->>API: authenticate/tenant/permission/zod/rateLimit
  API->>S: save(actor, tenantId, roleId, payload)
  S->>DB: BEGIN
  S->>R: lockRoleForUpdate(tenantId, roleId)
  R->>DB: SELECT ... FOR UPDATE
  S->>S: 检查角色保护、版本、目录归属和字段/维度规则
  S->>R: 读取事务内 before 快照
  S->>R: 按固定顺序替换操作、字段、维度规则
  S->>R: 更新 baseScope/defaultPolicy/version+1
  S->>R: 追加审计(before, after, diff)
  S->>DB: COMMIT
  API->>UI: 200 + 完整规范化配置
```

### 10.2 事务步骤

1. zod 在事务外完成结构和跨字段初步校验。
2. 开启事务，按 `tenant_id + role_id` 锁定角色行；不存在则回滚并返回 404。
3. 校验 `expectedVersion === roles.config_version`；不一致返回 409，不覆盖新配置。
4. 校验内置角色保护和当前租户全部目录引用；无效编码不得部分入库。
5. 在锁内重新读取 before 配置，并规范化 after：排序、去重拒绝、空授权移除、`all_except` 空例外转 `all`。
6. 若无变化，提交或回滚后返回 `changed=false`，版本保持不变。
7. 按固定顺序整体替换：操作授权 → 字段授权 → 维度规则 → 维度规则值。每类先 delete 再批量 insert，不能使用逐 Tab 独立事务。
8. 更新角色的 baseScope、默认策略、`config_version = expectedVersion + 1`；UPDATE 条件再次包含租户、角色和旧版本作为防御。
9. 计算并写入完整审计差异；审计插入失败则抛错并回滚全部业务写入。
10. 提交后返回最新完整配置。事务内禁止调用外部 HTTP 服务。

### 10.3 并发与性能

- 角色行锁是同一角色配置保存的互斥点，所有保存路径必须遵守同一锁顺序。
- 多维度和值按 code/ID 稳定排序后批量写入，减少死锁概率；批次大小固定，禁止拼接 SQL。
- 版本冲突与数据库死锁均不得返回“部分成功”。第一阶段不自动重试 PUT；如未来增加死锁重试，必须重跑整个事务且仍校验版本。
- 不用「先查版本再无锁更新」代替行锁；行锁与条件 UPDATE 双重防护。
- 不用分布式锁或新增 Redis；单 MySQL 行锁已满足当前部署约束。

### 10.4 失败审计

- 成功保存的审计与业务写同事务，审计失败则业务回滚。
- 鉴权拒绝、版本冲突、参数/目录校验失败没有业务事务可提交，使用独立 best-effort 失败审计；失败审计自身出错只记录 pino error，不改变原错误响应。
- 程序异常在业务回滚后可 best-effort 记录失败结果，但不记录堆栈、SQL 或完整敏感请求体。

---

## 十一、运行时功能/字段权限校验边界

### 11.1 本期必须执行的校验

- 配置 API 自身必须要求 `role:assign-perm`，判定严格按 §6.3 第一阶段规则，不做多角色合并。
- 保存时必须重新验证所有功能/字段组合和资源归属，不能信任前端勾选状态。
- 角色禁用后的权限失效由 L3-BPC-SPEC-004 鉴权查询保证：只读取 enabled 角色；本规格保存配置不自动启用角色。
- 配置保存后不得依赖 JWT 内权限；下一次授权查询读取新配置。

### 11.2 后续业务 API 的统一规则（本期只定义接缝）

- 操作权限：业务路由声明所需操作码，由服务端 `requirePermission` 校验。
- 字段查看：响应组装前按字段授权剔除不可见字段，不能仅前端隐藏。
- 字段脱敏：`canMask=true` 时在服务端输出脱敏值；算法由相应业务字段策略定义。
- 字段编辑：除操作权限外，还必须校验每个待修改字段的 `canEdit`；未授权字段应拒绝，不能静默忽略。
- 字段导出：同时要求导出操作码和 `canExport`；`canMask=true` 时导出同样脱敏。
- 菜单无字段目录不表示自动放行；业务模块接入前必须定义字段目录和安全默认。
- 多角色下上述能力的合并优先级受 Q-2 阻断，本规格不给出最终合并实现。

### 11.3 业务行级过滤硬阻断

在任何预算、审批、报表等 repository 中，以下行为均不属于本期且禁止出现：

- 根据 `baseScope` 自行添加组织或本人 WHERE 条件。
- 将多个维度默认按 AND 或 OR 拼接。
- 将默认排除解释为全不可见或其余可见的最终算法。
- 将多个角色的包含/排除规则自行做并集、交集或优先级覆盖。
- 为“提前支持”而复制一套未经评审的过滤工具函数。

---

## 十二、审计设计

### 12.1 成功差异内容

```json
{
  "functionPermissions": {
    "added": ["role:assign-perm"],
    "removed": ["user:update"]
  },
  "fieldPermissions": {
    "changed": [
      {
        "menuCode": "system.users",
        "fieldCode": "phone",
        "before": { "canView": true, "canMask": false, "canEdit": true, "canExport": true },
        "after": { "canView": true, "canMask": true, "canEdit": false, "canExport": true }
      }
    ]
  },
  "baseScope": { "before": "org", "after": "subtree" },
  "defaultDimensionPolicy": { "before": "include", "after": "exclude" },
  "dimensions": {
    "added": [],
    "removed": [],
    "changed": [
      {
        "dimensionCode": "region",
        "before": { "operator": "include", "selection": { "mode": "explicit", "valueCodes": ["east"] } },
        "after": { "operator": "exclude", "selection": { "mode": "all_except", "valueCodes": ["north"] } }
      }
    ]
  }
}
```

- 记录 actor 用户 ID、邮箱快照、目标角色 ID/code、结果、IP、UA、traceId、UTC 时间。
- 记录功能、字段、基础范围、默认策略和维度规则前后差异，不能只写“修改成功”。
- 不记录 access token、refresh token、Cookie、Authorization、密码或其他无关敏感信息。
- 审计 JSON 按 code 排序，保证测试与查询可重复。

---

## 十三、安全与租户隔离

1. 所有 SQL 参数化；编码筛选使用参数，不使用前端值拼接表名、列名或 ORDER BY。
2. 每个角色、目录、字段、维度和值查询均带 `tenant_id`；不能先按 ID 查出再只在 JS 中判断。
3. 跨租户角色统一 404；保存中的跨租户资源编码与未知编码统一 400/1205，降低枚举能力。
4. `tenantId` 只能来自服务端认证用户上下文，禁止 body/query 中同名参数覆盖。
5. 配置接口使用最小权限 `role:assign-perm`；该权限属于高危能力，种子只授予评审确认的角色。
6. Q-2 未裁决期间按 §6.3 第一阶段规则判定：`super_admin` 显式例外，仅单角色可依该角色权限放行，多角色且无 `super_admin` 一律 fail closed；不得以"任一角色有即可"作为过渡规则。
7. `super_admin` 保护在服务端执行；前端只读仅是体验。
8. 对保存接口独立限流、Origin 校验、helmet 和全局错误隐藏；日志记录 traceId、actor、roleId、duration，不记录完整请求载荷。
9. 所有列表有界：维度值 5/10/20；保存数组和 256KB body 双重限制；目录种子规模受控。
10. 不使用 `multipleStatements`；迁移与运行时账号分离，生产应用账号无 DDL 权限。
11. 目录名、角色名、维度 label 在 Vue 中按文本渲染，防止存储型 XSS。
12. 权限配置读取响应**强制** `Cache-Control: no-store`（成功与错误响应均加），避免共享缓存泄露租户配置。

---

## 十四、测试要点

### 14.1 后端单元测试

| 编号 | 场景 | 预期 |
| --- | --- | --- |
| T-01 | 合法完整载荷 | 规范化成功，可保存 |
| T-02 | body 含未知键/原型污染键 | 400/1001，不进入 service |
| T-03 | 未查看但脱敏/编辑/导出 | 400，不写库 |
| T-04 | 同时脱敏和编辑 | 单项与批量路径均拒绝 |
| T-05 | 全 false 字段行 | 400；前端应在提交前省略，任何情况下不得入库 |
| T-06 | 重复操作、字段或维度编码 | 400，不静默去重 |
| T-07 | 未知/停用/跨租户资源 | 400/1205，不泄露归属 |
| T-08 | 内置角色修改 baseScope | 409/1204 |
| T-09 | super_admin 保存 | 409/1203，无写入 |
| T-10 | 未配置维度 | 不保存空规则，默认策略独立保存 |
| T-11 | explicit 空值、all 空目录、all_except 排除全部 | 400/1206 |
| T-12 | all_except 空例外 | 规范化为 all |
| T-13 | 缺少某 Tab 对应授权 | 整体替换语义生效，对应分类清空，不保留旧行 |
| T-14 | expectedVersion 过旧 | 409/1202，after 不覆盖新值 |
| T-15 | 无实际变化 | changed=false，版本不变，无重复成功审计 |
| T-16 | 审计插入失败 | 全部授权和角色版本回滚 |
| T-17 | 任一子表写入失败 | 全部回滚，无部分成功 |
| T-18 | 权限码派生菜单 | 0 个操作则菜单未授权；字段/范围不影响菜单计数 |
| T-19a | `super_admin` + 其他任意角色 | 放行；不因多角色被拒绝，也不计算并集 |
| T-19b | 两个及以上非 `super_admin` 角色（各自分别含 / 不含所需权限） | 一律 403/1008 + 安全失败审计，无论个别角色是否含该权限 |
| T-19c | 仅 1 个启用角色且含 `role:assign-perm` | 放行 |
| T-19d | 仅 1 个启用角色但不含该权限 | 403/1008 |
| T-19e | 角色被禁用后再次请求 | 禁用角色不计入集合，按剩余角色重新判定；集合为空则 403 |
| T-20 | 配置读取 | 只返回目标角色原始规则，不执行 Q-1/Q-2 算法 |
| T-21 | 目录种子与 L3-BPC-SPEC-004 附录 A 逐项比对 | 模块/菜单/操作码集合完全一致（1/6/24），无缺失、无多余、无改名；`role:assign-perm` 唯一且挂在 `system.roles` 下；比对失败视为种子迁移未通过 |

### 14.2 数据库集成/HTTP 测试

- 两个并发保存使用相同版本：恰好一个成功，另一个 409；最终数据与胜出请求一致，仅一条成功审计。
- 整体保存同时修改操作、字段、基础范围和多个维度，逐表断言均为新快照。
- 在操作、字段、维度值和审计各阶段注入错误，断言所有表回滚。
- 两个租户使用相同角色码/目录码，互不能读取、引用或保存。
- 未登录 401、只有 `role:read` 403、保存限流 429、非法 Origin 403、body 超限 413/1207。
- 解析器顺序：50KB（>10KB、<256KB）的合法保存载荷必须成功，用于验证 256KB 路由解析器早于全局 10KB 注册。
- 维度名和值名搜索正确；维度列表不分页；值分页 5/10/20、越界页和 total 正确。
- `all/all_except` 跨页选择读取结果正确，不需要加载全量值页。
- 保存后的下一次授权查询使用新配置，无需重新签发 JWT（限 §6.3 允许的 `super_admin` 与单角色场景）；多角色且无 `super_admin` 仍返回 403，与 T-19b 一致。
- 审计包含完整 before/after/diff 和上下文，不含 token、Cookie、Authorization。
- 迁移 up/down 在空库和回填库验证；历史 001–003 不变，既有 L3-BPC-SPEC-001 认证测试全部回归。

### 14.3 前端组件/Store 测试

- 双主 Tab、功能/字段子 Tab、模块和菜单切换不丢失其他草稿。
- 菜单计数、已授权/未授权筛选、操作全选/清空/半选和统计一致。
- 字段查看联动、脱敏/编辑互斥、筛选后表头批量操作只影响当前结果。
- 基础范围说明、内置角色锁定、超级管理员全抽屉只读。
- 默认策略切换只更新未配置维度徽标，不改写已配置规则。
- 维度名称/值搜索、自动展开、高亮、已配置筛选和统计正确。
- 跨页选择、全选、半选、清空、5/10/20 分页正确且分页器左对齐；UI 分页不触发 dirty。
- 实际配置修改产生 dirty；搜索、筛选、Tab、展开和分页不产生 dirty。
- 重置恢复打开快照并清空 UI 条件；不是清空权限。
- 保存载荷覆盖全部 Tab，只含有授权项和已配置维度。
- 保存失败保留草稿；409 不自动覆盖；保存中禁止重复提交。
- 三语无 key 原文残留（仅限界面静态文案、枚举与字段名；角色名、维度值 `label` 等业务数据不参与翻译）；键盘、焦点、禁用和半选文本提示可用；800px/窄视口布局不溢出。

### 14.4 明确不测试为已实现的能力

- Q-1 的最终 AND/OR 查询结果。
- Q-2 的多角色有效权限合并结果。
- Q-4 的仅本人业务数据过滤结果。
- 尚未存在的预算、审批、报表业务 API 的字段脱敏或行级过滤。

---

## 十五、分阶段实施清单

### 阶段 0：评审与前置对齐（当前仅到本阶段）

- [ ] 评审 L3-BPC-SPEC-005，确认本文所有权、默认策略、选择表达式和 API 错误码。
- [ ] 评审 L3-BPC-SPEC-004 v1.0（已补齐，含 `roles/user_roles/organizations/audit_logs`、租户上下文与 `requirePermission`）。
- [ ] 确认目录种子范围：仅系统管理，还是包含原型全部业务模块。
- [ ] 提供各内置角色初始操作/字段授权矩阵；不从原型 checked 值猜定。
- [ ] L3-BPC-REQ-005 Q-3 确认关闭行为；Q-1/Q-2/Q-4 可继续未决，但相应运行时被阻断。

### 阶段 1：配置存储与只读目录（本期）

- [ ] 新增迁移和目录种子，回填角色范围与版本。
- [ ] 实现目录、维度摘要、维度值分页、角色配置 GET。
- [ ] 实现 zod、租户校验、内置角色保护和统一错误码。
- [ ] 实现单元和数据库集成测试。

### 阶段 2：抽屉与原子保存（本期）

- [ ] 实现 Vue/Element Plus 抽屉及共享 draft。
- [ ] 实现整抽屉 PUT、行锁、乐观版本、整体替换和审计同事务。
- [ ] 接入角色列表入口、只读态、三语、错误/加载/空态。
- [ ] 完成并发、审计回滚、保存失败保留草稿和可访问性测试。

### 阶段 3：系统管理授权联动（本期集成，依赖 L3-BPC-SPEC-004）

- [ ] 接入服务端操作权限和菜单入口派生，权限读取不依赖 JWT claim。
- [ ] 扩展 `/api/auth/me` 时保持 L3-BPC-SPEC-001 兼容，并区分原始角色能力与未来有效权限。
- [ ] 按 §6.3 第一阶段规则实现 `requirePermission`；多角色且无 `super_admin` 一律 fail closed，不得临时改用并集。
- [ ] 验证角色禁用和权限调整后下一次请求生效。

### 阶段 4：后续业务运行时（非本期）

- [ ] Q-2 裁决后实现多角色功能/字段合并。
- [ ] 各业务 REQ 实现服务端字段查看、脱敏、编辑、导出校验。
- [ ] Q-1、Q-2、Q-4 裁决后，在对应业务 REQ/SPEC 实现统一行级查询过滤。
- [ ] 增加针对真实业务表的过滤正确性、性能和越权回归测试。

---

## 十六、风险与应对

| 风险 | 等级 | 应对 |
| --- | --- | --- |
| L3-BPC-SPEC-004 未评审导致表或鉴权重复设计 | P0 | L3-BPC-SPEC-004 v1.0 已补齐并明确所有权；评审通过前不进入编码 |
| 把原型演示数据误作生产授权 | P0 | 目录与初始授权分开评审，种子可追溯 |
| 提前实现 Q-1/Q-2 造成错误数据可见性 | P0 | 明确代码禁区和后续阻断测试，不在业务 repository 加过滤 |
| 整抽屉覆盖其他管理员修改 | P0 | 行锁 + expectedVersion + 409，不自动覆盖 |
| 多表/审计部分成功 | P0 | 单事务，失败回滚，故障注入测试 |
| 维度全选导致大响应或超内存 | P1 | 选择表达式 + 值分页 + body/数组上限 |
| 多角色且无 `super_admin` 的管理员在 Q-2 前无法安全放行 | P1 | fail closed；单角色管理员与 `super_admin` 可正常验收，待 Q-2 裁决后开放 |
| 动态 all/all_except 新值继承带来授权扩张 | P1 | 评审确认语义、完整审计；业务过滤启用前再次复核 |
| 现有 10KB JSON 限制导致保存失败 | P1 | 保存路由的 256KB 解析器必须早于全局 10KB 注册（§7.6）；仅该路由放大；中间件显式处理 `entity.too.large` 返回 413/1207 |
| 字段码随文案变化 | P1 | 稳定 fieldCode 与 i18n nameKey 分离，发布后禁改 |

---

## 十七、待用户确认项

1. **前置规格**：L3-BPC-SPEC-004 v1.0 已落地并按下述方式划分所有权——角色基础、用户分配、组织、租户上下文与审计表归 L3-BPC-SPEC-004，本规格只拥有权限目录与角色配置聚合；请确认该划分无异议。
2. **目录范围**：种子仅包含已实施的系统管理，还是包含原型中的预算编制、预算执行、报表分析、审批中心全部目录？后者只代表可配置，不代表业务功能已交付。
3. **初始授权矩阵**：四个内置角色具体操作/字段授权由哪份已确认清单提供？本规格建议不要采用原型 `checked` 作为生产依据。
4. **自定义角色默认值**：是否同意初始 `baseScope=self`、`defaultDimensionPolicy=include`、功能/字段/维度规则为空？
5. **全选表达式**：是否接受 `all/all_except` 随启用目录值动态变化？若要求“保存时快照”，需改为服务端展开快照并重新评估大集合存储和读取契约。
6. **Q-2 前访问策略**：本次已在 §6.3 定稿为「`super_admin` 显式例外 + 仅单角色按角色权限放行 + 多角色且无 `super_admin` 一律拒绝」。是否确认该过渡规则？确认后 Q-2 裁决时只替换判定实现，不改接口契约。
7. **Q-3 关闭行为**：有未保存修改时，取消/关闭是直接放弃，还是弹二次确认？
8. **保留未决项**：Q-1、Q-2、Q-4 继续在 L3-BPC-REQ-005 中待裁决；本规格评审通过不代表这些算法已获批准。

---

## 十八、变更记录

| 日期 | 版本 | 说明 |
| --- | --- | --- |
| 2026-12-17 | v1.0 | 初稿：基于 L3-BPC-REQ-004 v1.1、L3-BPC-REQ-005 v1.0 与 v5 原型，核实现有认证实现，定义抽屉、分层、完整 API、MySQL 模型、整体保存事务、并发、审计、安全、测试与分阶段边界；Q-1/Q-2/Q-4 保持阻断。 |
| 2026-12-18 | v1.1 | 修复 L3-BPC-REVIEW-005 P1-1：§6.3 定义第一阶段唯一授权判定（`super_admin` 显式例外 + 仅单角色按角色权限放行 + 多角色且无 `super_admin` fail closed），消除"多角色默认拒绝"与"用 `super_admin` 验收"的矛盾；同步 §1.2、§1.4、§7.7、§11.1、§13、§14.1（T-19 拆为 T-19a～T-19e）、§14.2、§15 阶段 3、§17 第 6 项，并明确该判定不属于 Q-2 的多角色合并算法。 |
| 2026-12-18 | v1.2 | 关闭 L3-BPC-REVIEW-005 P0-1：L3-BPC-SPEC-004 系统管理 v1.0 已补齐（`roles/user_roles/organizations/budget_cycles/audit_logs`、租户上下文、`requirePermission`、审计同事务、迁移 004–010）；同步 §1.1 前置依赖、§1.4 阻断条件、§2.2 现状、§9.1 迁移归属、§15 阶段 0、§16 风险表；表所有权以 L3-BPC-SPEC-004 §5 与本文 §8.1 为准。 |
| 2026-12-18 | v1.3 | 承接 L3-BPC-REVIEW-004 P1-5：§8.4 增加角色删除级联契约，要求提供 `rolePermissionConfigRepository.removeByRoleId(conn, tenantId, roleId)`，供 L3-BPC-SPEC-004 删除角色时同事务清理四类子表；避免 RESTRICT 外键导致角色删除失败。 |
| 2026-12-18 | v1.4 | 清理 L3-BPC-REVIEW-005 的 8 项 P2：① 413 改用专用码 1207 `PAYLOAD_TOO_LARGE`，不再复用 1001；② §8.2/§8.4 要求目录表与维度表建 `uk_<表名>_tenant_id_id` 以支撑组合外键；③ 明确维度值 `label` 属业务数据、不参与三语，§14.3 验收口径收窄；④ `$reset` 改为显式 `reset()`；⑤ 新增 404/1208 `DIMENSION_NOT_FOUND` 覆盖维度摘要与维度值分页；⑥ §4.4 固定基础范围说明文案 i18n key、§5.3 规定分页器左对齐；⑦ `changed=false` 时补 `savedAt` 与 200 语义；⑧ §8.1 `roles.status` 补默认值与三条 CHECK，`no-store` 由建议改为强制。 |
| 2026-12-18 | v1.5 | 闭环 L3-BPC-REVIEW-005 的 3 项 P1：① §7.6 增加解析器挂载顺序硬约束（256KB 路由解析器必须早于全局 10KB），并新增 50KB 合法载荷测试，防止保存接口 100% 413；② §7.6 定义目录停用后的读写语义，§7.2 追加 `disabledReferences` 增量字段，避免"静默过滤导致下次保存丢授权"或"原样返回导致必然 1205"两难；③ 三组数组明确必填、允许 `[]`、缺失或 `null` 返回 400/1001，禁止「可选字段 + 默认空数组」。 |
| 2026-12-18 | v1.6 | 闭环 L3-BPC-REVIEW-006：① §9.1 目录种子改为模块/菜单/操作码以 L3-BPC-SPEC-004 附录 A 为唯一来源，本规格只补字段与维度目录；② i18n 前缀统一为 `permissionCatalog.*`；③ §7.5 注明维度值分页默认 5 为选择器场景的显式豁免。 |
| 2026-12-18 | v1.7 | §14.1 新增 T-21：目录种子与 L3-BPC-SPEC-004 附录 A 逐项比对（1/6/24 一致、`role:assign-perm` 唯一），把 L3-BPC-REVIEW-006 的遗留实现期验证项固化为验收断言。 |
