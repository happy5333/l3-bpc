# L3-BPC-SPEC-004 系统管理

- 关联需求：L3-BPC-REQ-004 系统管理 v1.1、L3-BPC-REQ-005 角色权限配置 v1.0、L3-BPC-REQ-001 用户注册 v1.13、L3-BPC-REQ-003 工作台 v1.8
- 关联规格：L3-BPC-SPEC-001 用户注册 v1.15（认证、用户基础表、`/me` 扩展）；L3-BPC-SPEC-005 角色权限配置 v1.7（权限目录与角色配置聚合）
- 状态：**已评审**（2026-12-18 用户确认「规格通过」）
- 版本：v1.4
- 日期：2026-12-18
- 技术栈：Node.js 22 + Express 4.21 + mysql2/promise + zod；MySQL 8.0；Vue 3 + TypeScript + Pinia + Element Plus
- 文档约束：本文未评审通过前，禁止进入系统管理业务编码、数据库迁移或锁文件变更。

---

## 一、目标与范围

### 1.1 目标

1. 为 L3-BPC-REQ-004 的 7 个模块提供统一的所有权、数据模型、接口契约与鉴权骨架。
2. 明确 L3-BPC-SPEC-005 所依赖的全部前置能力：`roles` 完整字段、`user_roles`、`organizations`、`audit_logs`、租户上下文、`requirePermission`、审计同事务写入。
3. 阶段一交付 P0 四模块（用户、角色与权限、组织架构、预算周期）的真实接口与页面。
4. 阶段一定义并启用审计**写入**；P1 三模块（审批流配置、系统参数、日志审计查询）只定义契约与数据模型，界面保持占位。

### 1.2 本期实施范围（P0）

- `users` 表扩展与用户管理（列表、新建、编辑、启停、重置密码、分配角色）。
- `roles` / `user_roles` 与角色基础信息 CRUD、启停、删除守卫。
- `organizations` 树形结构与增删改、移动、启停。
- `budget_cycles` 与状态机、唯一当前周期、选项接口。
- `audit_logs` 建表、同事务追加、登录事件写入、保留期清理任务。
- `authenticate` + `tenantContext` + `requirePermission` + `validateRequest` 四个中间件。
- `/api/auth/me` 增量扩展（只加字段，不改既有字段语义）。
- 系统管理菜单可见性、路由守卫与后端鉴权双重控制。

### 1.3 明确不在本期实施

- 权限目录、字段目录、业务维度与角色权限配置聚合（L3-BPC-SPEC-005 所有）。
- 菜单管理、租户管理、订阅计费、运营控制台；仅保留 §9 的 5 个接缝。
- 审批流运行引擎、审批实例、待办与通知；审批流**配置**的表结构与接口也留待阶段二补丁规格（见 §5.8）。
- 业务单据中的行级强制过滤（待 L3-BPC-REQ-005 Q-1/Q-2/Q-4 裁决）。
- 用户物理删除、批量导入、邮件邀请、强制首次改密、SSO/外部身份登录。
- 审计日志查询界面与导出（P1）；本期只写不查。

### 1.4 阻断声明

| 阻断项 | 本期可以做 | 严禁做 | 解除条件 |
| --- | --- | --- | --- |
| L3-BPC-SPEC-005 未评审 | 定义角色配置聚合所需的表与接口边界 | 在本规格内重复实现权限目录、字段权限、维度规则 | L3-BPC-SPEC-005 评审通过并回签 §8 的所有权表 |
| Q-1/Q-2/Q-4 未裁决 | 存储并返回 `base_scope`、默认策略、维度规则原值 | 在用户/组织/周期等任何 repository 中自行拼行级 WHERE | 对应业务 REQ 形成书面裁决 |
| P1 模块未评审 | 定义 `system_params` 表与 ConfigService 接口 | 提供参数维护界面、审批流页面 | 阶段二单独评审 |
| 单租户假设 | 全部表预留 `tenant_id` 并固定默认租户 | 提供租户切换、跨租户查询入口 | 多租户运营平台立项 |

---

## 二、现状与差距

### 2.1 已核实的现有能力

| 区域 | 当前源码事实 | 复用方式 |
| --- | --- | --- |
| 认证 | `server/src/middlewares/authenticate.js:15-27`：HS256 白名单、`sub` 正整数、注入 `req.auth={userId,email}` | 直接复用，不加入权限 claim |
| 用户表 | `server/migrations/001_create_users.sql`：id/email/password_hash/created_at/updated_at | 追加字段，不改历史迁移 |
| 会话 | `refresh_tokens` 表 + 全量吊销语义；`server/src/services/auth.service.js` | 禁用用户、重置密码时复用全量吊销 |
| 事务 | `server/src/db/pool.js:18-32` `withTransaction(callback)` 注入 connection | 所有跨表写入复用 |
| 校验 | `server/src/middlewares/validate.js:3-14` 只校验 body | 扩展为 params/query/body 三处 |
| 错误 | `server/src/utils/errors.js:1-12` 1001–1009/5000；`error-handler.js` 统一映射 | 追加新码与 `DOMAIN_ERROR_STATUS` 映射 |
| 请求体 | `server/src/app.js:20` 全局 `limit:'10kb'` | 本规格接口不放大；L3-BPC-SPEC-005 保存路由的 256KB 解析器须早于全局 10KB 注册（见 L3-BPC-SPEC-005 §7.6） |
| 限流 | `server/src/app.js:42-56` 全局 100 次/分钟 | 敏感接口叠加独立限流 |
| 迁移 | `server/migrations/` 001–003，均含 down | 本规格占用 004–010 |

### 2.2 当前不存在、不得虚构的能力

- 无角色、用户角色、组织、预算周期、审计、系统参数表。
- 无 `/api/system/**` 路由、无 `requirePermission`、无租户上下文中间件。
- 无系统管理页面源码；`client/src` 只有工作台、登录注册与导航骨架。
- `users` 无显示名、状态、组织、租户字段，`/api/auth/me` 只返回 id/email/createdAt。

---

## 三、关键设计决策

1. **单租户先行、字段先行**：所有新表含 `tenant_id`，本期固定默认租户并从服务端上下文注入，接口不接受前端传租户。
2. **JWT 不携带权限**：权限实时读库；调整权限后下一次请求即生效（对应 L3-BPC-REQ-004 量化成功标准）。
3. **角色是权限聚合根**：`roles` 承载 `base_scope`、`default_dimension_policy`、`config_version`；功能/字段/维度子表由 L3-BPC-SPEC-005 所有。
4. **角色基础信息与权限配置分离**：本规格只允许改名称、描述、状态；`base_scope`、默认策略、`config_version` 只能由 L3-BPC-SPEC-005 的整体保存接口修改。
5. **保留角色码**：`super_admin` / `budget_admin` / `approver` / `submitter` 为保留码，自定义角色不得占用（数据库 CHECK + 服务层双重拦截）。
6. **内置角色分级保护**：全部内置角色不可删除、不可改编码；`super_admin` 的权限配置只读（L3-BPC-SPEC-005 §4.4）。
7. **组织采用邻接表 + 路径字段**：`parent_id` + `path`（如 `/1/5/12/`）+ `level`，子树查询用路径前缀，避免递归 CTE，移动时整树改写路径。
8. **唯一当前周期用生成列保证**：`current_flag = IF(is_current=1,1,NULL)` + `uk(tenant_id,current_flag)`，数据库层面根除双当前周期。
9. **审计同事务**：P0 写操作与审计在同一 connection 内提交；审计失败则业务回滚。
10. **菜单入口由操作权限派生**：菜单可见性 = 该菜单下至少一个已授权操作，与 L3-BPC-SPEC-005 §4.2 完全一致，不在本规格另立规则。

---

## 四、领域模型

```text
TenantContext { tenantId, userId, email, roles[], enabledPermissions[] }

UserSummary {
  id, email, displayName, organizationId, organizationName,
  status: 'enabled' | 'disabled', roles: RoleRef[],
  lastLoginAt, createdAt
}

Role {
  id, code, name, description, isBuiltIn,
  status: 'enabled' | 'disabled',
  baseScope: 'self' | 'org' | 'subtree' | 'all',
  defaultDimensionPolicy: 'include' | 'exclude',
  configVersion, userCount
}

OrganizationNode {
  id, parentId, code, name, type: 'company' | 'department',
  leaderUserId, leaderName, leaderStatus, sortOrder,
  level, path, status, memberCount, children[]
}

BudgetCycle {
  id, code, name, startDate, endDate,
  status: 'draft' | 'open' | 'locked' | 'closed', isCurrent
}

AuditEvent {
  tenantId, actorUserId, actorEmailSnapshot, module, action,
  targetType, targetId, result: 'success' | 'failure',
  before, after, diff, ip, userAgent, traceId
}
```

---

## 五、数据模型

> 统一要求：MySQL **最低 8.0.16**（CHECK 约束自该版本生效；低于此版本需改用触发器等价实现，且迁移 004 启动时校验版本并 fail fast）、InnoDB、`utf8mb4` / `utf8mb4_general_ci`、每表含 `id BIGINT UNSIGNED PK AUTO_INCREMENT` 与 `created_at`/`updated_at DATETIME`，所有字段带 COMMENT；以下仅列业务字段、约束与索引。

### 5.0 `tenants`（迁移 004，与 `users` 扩展同批）

| 字段 | 类型/约束 | 说明 |
| --- | --- | --- |
| `code` | VARCHAR(50) NOT NULL | 租户编码，全局唯一 |
| `name` | VARCHAR(100) NOT NULL | 租户名称 |
| `status` | VARCHAR(16) NOT NULL DEFAULT 'enabled' | enabled/disabled |

- 唯一索引 `uk_tenants_code(code)`；迁移 004 内写入默认租户行 `id=1, code='default'`。
- 唯一职责：① 作为 `tenant_id` 的锚点与未来多租户接缝；② 作为**租户级互斥点**，周期区间判重、组织移动、需要串行化的租户级写入统一 `SELECT id FROM tenants WHERE id = ? FOR UPDATE`。
- 本期不提供任何租户读写接口，业务代码不得按租户编码查询或切换租户。

### 5.1 `users` 扩展（迁移 004）

| 字段 | 类型/约束 | 说明 |
| --- | --- | --- |
| `tenant_id` | BIGINT UNSIGNED NOT NULL DEFAULT 1 | 默认租户 |
| `display_name` | VARCHAR(50) NOT NULL DEFAULT '' | 显示名；接口层必填，DB 默认值仅兜底存量行 |
| `organization_id` | BIGINT UNSIGNED NULL | 所属组织，可空 |
| `status` | VARCHAR(16) NOT NULL DEFAULT 'enabled' | enabled/disabled |
| `last_login_at` | DATETIME NULL | 最后登录成功时间 |
| `auth_provider` | VARCHAR(32) NOT NULL DEFAULT 'local' | 接缝字段 |
| `external_subject` | VARCHAR(191) NULL | 接缝字段 |

- 唯一索引保持 `uk_users_email(email)`，新增 `uk_users_tenant_id_id(tenant_id, id)` 供 `user_roles` 等子表的组合外键引用（缺此索引时迁移 005 报 errno 1822）；查询索引 `idx_users_tenant_status(tenant_id,status)`、`idx_users_tenant_org(tenant_id,organization_id)`。
- 邮箱仍为登录标识，创建后不可修改；`display_name`、`organization_id`、`status` 可改。
- CHECK：`chk_users_status CHECK (status IN ('enabled','disabled'))`；`display_name` 的必填（trim 后 1–50 字符）由 zod 在接口层强制，DB 默认 `''` 只用于兼容 001–003 已存在的行。

### 5.2 `roles`（迁移 005）

| 字段 | 类型/约束 | 说明 |
| --- | --- | --- |
| `tenant_id` | BIGINT UNSIGNED NOT NULL | 租户 |
| `code` | VARCHAR(50) NOT NULL | 租户内唯一，创建后不可改 |
| `name` | VARCHAR(100) NOT NULL | 名称 |
| `description` | VARCHAR(500) NOT NULL DEFAULT '' | 描述 |
| `is_built_in` | TINYINT(1) NOT NULL DEFAULT 0 | 内置标记 |
| `status` | VARCHAR(16) NOT NULL DEFAULT 'enabled' | enabled/disabled |
| `base_scope` | VARCHAR(16) NOT NULL DEFAULT 'self' | 四值枚举 |
| `default_dimension_policy` | VARCHAR(16) NOT NULL DEFAULT 'include' | include/exclude |
| `config_version` | INT UNSIGNED NOT NULL DEFAULT 1 | L3-BPC-SPEC-005 乐观锁版本 |

- 唯一索引：`uk_roles_tenant_id_code(tenant_id, code)`、`uk_roles_tenant_id_id(tenant_id, id)`（供子表组合外键）。查询索引：`idx_roles_tenant_id_status(tenant_id, status)`。
- CHECK：`chk_roles_base_scope CHECK (base_scope IN ('self','org','subtree','all'))`、`chk_roles_default_policy CHECK (default_dimension_policy IN ('include','exclude'))`、`chk_roles_status CHECK (status IN ('enabled','disabled'))`。
- CHECK：`chk_roles_reserved_code CHECK (is_built_in = 1 OR code NOT IN ('super_admin','budget_admin','approver','submitter'))`——自定义角色占用保留码直接被数据库拒绝。
- 内置角色种子：`super_admin`(all) / `budget_admin`(all) / `approver`(subtree) / `submitter`(self)，`is_built_in=1`、`config_version=1`。

### 5.3 `user_roles`（迁移 005）

| 字段 | 类型/约束 |
| --- | --- |
| `tenant_id`、`user_id`、`role_id` | BIGINT UNSIGNED NOT NULL |

- 唯一索引 `uk_user_roles_tenant_user_role(tenant_id, user_id, role_id)`；查询索引 `idx_user_roles_tenant_role(tenant_id, role_id)`（角色删除守卫与关联用户数）。
- 组合外键指向 `users(tenant_id,id)` 与 `roles(tenant_id,id)`，阻止跨租户关联。
- 每个用户至少保留 1 个角色（服务层校验，不做 DB 约束）。

### 5.4 `organizations`（迁移 006）

| 字段 | 类型/约束 | 说明 |
| --- | --- | --- |
| `tenant_id` | BIGINT UNSIGNED NOT NULL | 租户 |
| `parent_id` | BIGINT UNSIGNED NULL | 上级，根为 NULL |
| `code` | VARCHAR(50) NOT NULL | 租户内唯一，不可改 |
| `name` | VARCHAR(100) NOT NULL | 名称 |
| `type` | VARCHAR(16) NOT NULL | company/department |
| `leader_user_id` | BIGINT UNSIGNED NULL | 负责人，须为启用用户 |
| `sort_order` | INT NOT NULL DEFAULT 0 | 同级排序 |
| `level` | TINYINT UNSIGNED NOT NULL DEFAULT 1 | 层级 1–10 |
| `path` | VARCHAR(500) NOT NULL | `/1/5/12/` 形式，含自身 ID |
| `status` | VARCHAR(16) NOT NULL DEFAULT 'enabled' | enabled/disabled |

- 唯一索引 `uk_organizations_tenant_code(tenant_id, code)`、`uk_organizations_tenant_id(tenant_id, id)`（供组合外键）。
- 查询索引 `idx_organizations_tenant_parent(tenant_id, parent_id)`、`idx_organizations_tenant_path(tenant_id, path(191))`。
- CHECK：`level BETWEEN 1 AND 10`、`type IN ('company','department')`、`status IN ('enabled','disabled')`。
- `path` 由服务端维护，不接受前端传入。因路径含自身 ID，采用**同事务两步写入**：INSERT 时 `path` 先写入父节点路径（根节点为 `/`），取得自增 ID 后执行 `UPDATE organizations SET path = CONCAT(父path, id, '/') WHERE id = ?`；`level = 父level + 1`（根为 1）。两步之间不提交事务，外部不可见。

### 5.5 `budget_cycles`（迁移 007）

| 字段 | 类型/约束 | 说明 |
| --- | --- | --- |
| `tenant_id` | BIGINT UNSIGNED NOT NULL | 租户 |
| `code` | VARCHAR(50) NOT NULL | 租户内唯一，非草稿不可改 |
| `name` | VARCHAR(100) NOT NULL | 名称 |
| `start_date` | DATE NOT NULL | 开始日期 |
| `end_date` | DATE NOT NULL | 结束日期 |
| `status` | VARCHAR(16) NOT NULL DEFAULT 'draft' | draft/open/locked/closed |
| `is_current` | TINYINT(1) NOT NULL DEFAULT 0 | 是否当前周期 |
| `current_flag` | TINYINT UNSIGNED GENERATED ALWAYS AS (IF(is_current = 1, 1, NULL)) STORED | 唯一当前周期守卫 |

- 唯一索引 `uk_budget_cycles_tenant_code(tenant_id, code)`、`uk_budget_cycles_tenant_current(tenant_id, current_flag)`（NULL 不参与唯一，天然允许其余行）。
- CHECK：`start_date < end_date`、`status IN ('draft','open','locked','closed')`。
- 日期重叠由服务层在事务内校验（`start_date <= 新end AND end_date >= 新start`），不做 DB 约束。

### 5.6 `audit_logs`（迁移 008）

| 字段 | 类型/约束 | 说明 |
| --- | --- | --- |
| `tenant_id` | BIGINT UNSIGNED NOT NULL | 租户 |
| `actor_user_id` | BIGINT UNSIGNED NULL | 操作人；未知账号登录失败时为 NULL |
| `actor_email_snapshot` | VARCHAR(191) NOT NULL | 邮箱快照 |
| `module` | VARCHAR(64) NOT NULL | 如 `system.role` |
| `action` | VARCHAR(64) NOT NULL | 如 `role.permission.update` |
| `target_type` | VARCHAR(64) NOT NULL | 对象类型 |
| `target_id` | VARCHAR(64) NOT NULL DEFAULT '' | 对象 ID（字符串化） |
| `result` | VARCHAR(16) NOT NULL | success/failure |
| `before_json`、`after_json`、`diff_json` | JSON NULL | 变更前后与差异 |
| `ip` | VARCHAR(45) NOT NULL DEFAULT '' | IPv4/IPv6 |
| `user_agent` | VARCHAR(255) NOT NULL DEFAULT '' | UA |
| `trace_id` | VARCHAR(64) NOT NULL DEFAULT '' | 请求追踪 |

- 查询索引 `idx_audit_logs_tenant_created(tenant_id, created_at)`、`idx_audit_logs_tenant_module_action(tenant_id, module, action)`、`idx_audit_logs_tenant_actor(tenant_id, actor_user_id)`。
- 只追加：不提供 UPDATE/DELETE 接口；应用账号仅授予 SELECT/INSERT。
- 登录失败场景：邮箱不存在时 `actor_user_id = NULL`，以 `actor_email_snapshot` 定位；其余写操作 `actor_user_id` 必填。
- `module` 固定枚举，不得自造：`auth.login`、`auth.password`、`system.user`、`system.role`、`system.org`、`system.cycle`、`system.param`。P1 审计查询的「登录日志」按 `module='auth.login'` 分流，「操作日志」为其补集，不需要额外分类字段。`auth.password` 由 L3-BPC-SPEC-002（找回密码）使用。
- 保留天数读取 `ConfigService.get('audit.retentionDays')`（范围 30–3650，默认 180）；读取失败用默认值并记 warn，不阻断清理任务。清理按 `created_at` 分批删除，批大小 1000。
- 保留期默认 180 天，定时任务按 `created_at` 分批删除（批大小 1000，避免长事务）。

### 5.7 `system_params`（迁移 010，P1 建表，本期只读）

| 字段 | 类型/约束 | 说明 |
| --- | --- | --- |
| `scope` | VARCHAR(16) NOT NULL | platform/tenant |
| `tenant_id` | BIGINT UNSIGNED NOT NULL DEFAULT 0 | platform 级为 0 |
| `param_group` | VARCHAR(32) NOT NULL | basic/finance/notify/security/integration |
| `param_key` | VARCHAR(100) NOT NULL | 唯一键 |
| `value_type` | VARCHAR(16) NOT NULL | string/number/boolean/json |
| `value` | TEXT NOT NULL | 值 |
| `is_builtin` | TINYINT(1) NOT NULL DEFAULT 0 | 内置只读 |
| `sort_order` | INT NOT NULL DEFAULT 0 | 排序 |

- 唯一索引 `uk_system_params_scope_tenant_key(scope, tenant_id, param_key)`。

### 5.8 P1 延迟项（本版不定义）

- 审批流配置表（`approval_flows`、`approval_flow_nodes`）与其接口：阶段二以独立补丁规格提出，避免与运行引擎设计冲突；本规格 §6 不给出对应接口。
- 审计查询/导出接口：P1 补丁规格定义查询条件、分页、导出限流与 CSV 流式响应。
- 上述两项目前只有 L3-BPC-REQ-004 的需求描述，**不得**按需求表直接建表或实现接口。

---

## 六、接口契约

### 6.1 通用约定

- Base URL `/api`；全部接口要求 Bearer access token（`authenticate`）。
- 响应统一 `{ code, message, data }`；成功 `code=0`。
- 分页：`page` 正整数默认 1，`pageSize` 枚举 20/50/100 默认 20（上限 100）。
- 列表默认按 `sort_order, id` 或业务指定字段稳定排序，禁止拼接动态 ORDER BY。
- 时间 ISO 8601 UTC；BIGINT ID 以十进制字符串返回（`/api/auth/me` 例外，见 §6.6）。
- 所有列表与详情查询自动带 `tenant_id`；跨租户对象一律 404/1004。

### 6.2 用户管理（`/api/system/users`）

| 方法/路径 | 权限码 | 说明 |
| --- | --- | --- |
| `GET /` | `user:read` | 分页列表，支持 `keyword`（邮箱/显示名）、`status`、`roleId`、`organizationId`、`includeSubtree`（默认 true） |
| `POST /` | `user:create` | 新建：`email`、`displayName`、`password`、`organizationId`、`roleIds`（≥1）、`status` |
| `PATCH /:userId` | `user:update` | 仅 `displayName`、`organizationId`、`status`；请求体不得出现 email/password |
| `POST /:userId/password-reset` | `user:reset-password` | `{ password, confirmPassword, operatorPassword }`，成功后吊销该用户全部 refresh token |
| `PUT /:userId/roles` | `user:assign-role` | `{ roleIds }`，至少 1 个，整体替换 |

约束：

- 邮箱 trim + 小写，租户内唯一；重复返回 409/1002。
- 密码强度沿用 L3-BPC-SPEC-001（8–64 位、含字母与数字、UTF-8 ≤ 72 字节），bcrypt cost 12。
- 禁用用户：同事务内删除该用户全部 refresh token；已签发 access token 在剩余寿命（≤15 分钟）内仍有效，作为已记录边界。
- **重置密码需操作人二次校验**：请求体必须携带 `operatorPassword`，服务端 bcrypt 校验当前操作人密码；失败返回 403/1117 并写安全失败审计，不修改任何数据。禁止用「新密码二次确认」代替身份复核。
- 禁止禁用自己（409/1102）；禁止禁用或降权最后一名启用 `super_admin`（409/1101）。
- 最后管理员守卫的并发互斥点：对 `roles(tenant_id, code='super_admin')` 行 `SELECT ... FOR UPDATE` 后再统计启用用户数。
- **全局锁顺序**：`tenants` → `roles` → 业务行（`user_roles`/`organizations`/`budget_cycles`）；任何写路径不得逆序加锁。
- 组织引用校验：请求携带 `organizationId` 时必须是同租户且 `status='enabled'` 的组织，否则 400/1118（无效引用）；禁用组织不得被选为新归属，但已有用户保留原归属不做级联。
- 角色引用校验：`roleIds` 中每个角色必须是同租户且 `status='enabled'`；含禁用或不存在的角色返回 400/1118，并逐项列出非法 ID。编辑用户状态不校验既有角色，避免禁用角色后无法禁用其成员。

### 6.3 角色（`/api/system/roles`）

| 方法/路径 | 权限码 | 说明 |
| --- | --- | --- |
| `GET /` | `role:read` | 列表：名称、编码、基础范围摘要、已配置维度数、内置标记、关联用户数、状态、更新时间；支持 `keyword`、`status` |
| `POST /` | `role:create` | `code`、`name`、`description`；`base_scope` 固定 `self`，不接受前端传入 |
| `PATCH /:roleId` | `role:update` | 仅 `name`、`description`；内置角色亦不可改 `code` |
| `PATCH /:roleId/status` | `role:update` | `{ status }`；禁用后该角色权限对所有成员立即失效；`super_admin` 角色禁止禁用（409/1116） |
| `DELETE /:roleId` | `role:delete` | 内置角色 409/1105；有关联用户 409/1103；同事务清理 L3-BPC-SPEC-005 权限配置子表 |

- 保留码冲突返回 409/1115；编码格式：字母、数字、下划线、连字符，2–50 字符，以字母或数字开头，**区分大小写**（保留码判定忽略大小写，`SUPER_ADMIN` 同样视为保留码）。角色、组织、预算周期三类编码共用同一规则。
- `base_scope`、`default_dimension_policy`、`config_version` **只允许** L3-BPC-SPEC-005 的 `PUT /api/system/roles/:roleId/permission-config` 修改。
- 角色权限配置接口的归属与契约以 L3-BPC-SPEC-005 §7 为准，本规格不重复定义。
- 删除自定义角色的完整事务：锁 `roles` 行 → 校验内置与引用 → 调用 L3-BPC-SPEC-005 的 `rolePermissionConfigRepository.removeByRoleId(conn, tenantId, roleId)` 清理功能、字段、维度规则与规则值 → 删除 `roles` 行 → 审计记录被清理的子表行数。缺此步骤时 L3-BPC-SPEC-005 的 RESTRICT 外键会使删除必然失败。
- `super_admin` 角色禁止禁用：禁用比删除更致命（全部超管成员立即失权且无人可恢复），该守卫不做例外配置。
- 阶段 3 之前（L3-BPC-SPEC-005 迁移未落地）`GET /` 的「已配置维度数」返回 `null` 而非 `0`，避免把「未接入」误示为「未配置」。

### 6.4 组织架构（`/api/system/organizations`）

| 方法/路径 | 权限码 | 说明 |
| --- | --- | --- |
| `GET /tree` | `org:read` | 一次返回整棵树（不分页），含 `level`、`path`、`memberCount`、`leaderStatus`；`keyword` 过滤返回命中节点及其祖先链 |
| `POST /` | `org:create` | `parentId`、`type`、`code`、`name`、`leaderUserId`、`sortOrder` |
| `PATCH /:orgId` | `org:update` | 仅 `name`、`leaderUserId`、`sortOrder` |
| `POST /:orgId/move` | `org:move` | `{ parentId }`；禁止移到自身或后代、禁止超过 10 层 |
| `PATCH /:orgId/status` | `org:status` | 启用/禁用；禁用不影响历史数据与已关联用户 |
| `DELETE /:orgId` | `org:delete` | 有子节点 409/1106；有关联用户 409/1107 |

- 移动在单事务内完成：先 `SELECT id FROM tenants WHERE id = ? FOR UPDATE` 取租户级互斥 → 锁被移动节点与新父节点 → 校验环形 → 计算新 path/level → `UPDATE ... WHERE path LIKE '旧path%'` 批量改写子树。
- `memberCount` 口径：本节点**直属**用户数（`users.organization_id` 等于本节点，含禁用用户）；子树规模由前端按树结构自行累加，接口不返回递归统计，避免大组织下的额外查询。
- `keyword` 语义：命中节点返回完整节点结构并置 `matched=true`，其祖先链补齐并置 `matched=false`，`children` 只保留命中分支；无命中的分支不返回。未传 `keyword` 时返回整棵树、`matched` 均为 `true`。
- `leaderUserId` 必须为同租户启用用户，否则 400/1118 语义（无效引用）。

### 6.5 预算周期（`/api/system/budget-cycles`）

| 方法/路径 | 权限码 | 说明 |
| --- | --- | --- |
| `GET /` | `cycle:read` | 列表，支持 `status`、`year`，默认按 `start_date` 倒序 |
| `POST /` | `cycle:create` | 创建草稿；编码唯一、名称必填、`start_date < end_date`、区间不重叠 |
| `PATCH /:cycleId` | `cycle:update` | 仅草稿可改编码/名称/日期 |
| `DELETE /:cycleId` | `cycle:delete` | 仅草稿且非当前 |
| `POST /:cycleId/status` | `cycle:status` | 状态流转：draft→open→locked→closed，关闭不可逆；重复提交当前状态幂等返回 200 |
| `POST /:cycleId/current` | `cycle:set-current` | 仅 open 可设为当前，原当前自动取消 |
| `GET /options` | `cycle:read` | 非草稿周期选项，供顶栏选择器消费 |

- 设为当前：同一事务内 `UPDATE budget_cycles SET is_current=0 WHERE tenant_id=? AND is_current=1` 再置 1；唯一索引兜底并发。
- 当前周期不可直接关闭（409/1113），需先将其他周期设为当前。
- 状态幂等语义：目标状态与当前状态相同时返回 200，不重复写审计、不更新 `updated_at`；只有非法流转（如 closed→open、draft→closed）才返回 409/1111。
- 周期日期重叠校验在事务内完成：先 `SELECT id FROM tenants WHERE id = ? FOR UPDATE` 取得租户级互斥（草稿期 `is_current` 行不存在，不能作为锁对象），再按 `tenant_id + start_date/end_date` 判重并插入，保证并发创建无法插入重叠区间。

### 6.6 `/api/auth/me` 扩展（兼容性约束）

只新增字段，不改 `id`/`email`/`createdAt` 语义：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "id": 1,
    "email": "admin@example.com",
    "createdAt": "2026-12-18T00:00:00.000Z",
    "displayName": "系统管理员",
    "tenantId": 1,
    "organizationId": 3,
    "status": "enabled",
    "roles": [
      { "id": 1, "code": "super_admin", "name": "超级管理员", "isBuiltIn": true, "baseScope": "all" }
    ],
    "effectivePermissions": ["role:read", "user:read"],
    "permissionsDeterminable": true
  }
}
```

- `effectivePermissions` 仅在 L3-BPC-SPEC-005 §6.3 可判定场景（`super_admin` 或单角色）返回数组，否则 `null` 且 `permissionsDeterminable=false`。
- 类型兼容：`/me` 的 `id` 保持既有 `number`，新增 `tenantId`/`organizationId`/`roles[].id` 同为 `number`；§6.1 的字符串约定只适用于 `/api/system/**`。本接口的字段与语义由 L3-BPC-SPEC-001 v1.15 §3.8 定义，此处仅同步副本。
- 禁止返回多角色合并结果；禁止把 `super_admin` 压入现有单值 `UserProfile.role`。

### 6.7 审计与错误码

- 本规格不对外提供审计读写接口（查询为 P1）；写入由服务层在业务事务内调用。
- 错误码在现有 `ERROR_CODES` 基础上追加，`DOMAIN_ERROR_STATUS` 同步补映射：

| HTTP | code | 常量 | 场景 |
| --- | --- | --- | --- |
| 401 | 1010 | `ACCOUNT_DISABLED` | 账号已禁用，登录/刷新被拒 |
| 403 | 1114 | `TENANT_CONTEXT_MISSING` | 用户缺少租户归属 |
| 409 | 1101 | `LAST_SUPER_ADMIN_PROTECTED` | 禁用/降权最后一名启用超级管理员 |
| 409 | 1102 | `SELF_DISABLE_FORBIDDEN` | 禁用自己 |
| 409 | 1103 | `ROLE_IN_USE` | 角色仍被用户引用 |
| 409 | 1105 | `BUILTIN_ROLE_PROTECTED` | 删除/改编码内置角色 |
| 409 | 1115 | `RESERVED_ROLE_CODE` | 自定义角色使用保留码 |
| 409 | 1116 | `SUPER_ADMIN_ROLE_PROTECTED` | 禁用 `super_admin` 角色 |
| 403 | 1117 | `OPERATOR_VERIFY_FAILED` | 重置密码时操作人密码校验失败 |
| 400 | 1118 | `REFERENCE_INVALID` | 组织/角色/负责人等引用无效：不存在、跨租户或已停用 |
| 409 | 1106 | `ORG_HAS_CHILDREN` | 组织存在子节点 |
| 409 | 1107 | `ORG_HAS_MEMBERS` | 组织存在关联用户 |
| 400 | 1108 | `ORG_MOVE_INVALID` | 移到自身/后代 |
| 400 | 1109 | `ORG_DEPTH_EXCEEDED` | 超过 10 层 |
| 409 | 1110 | `CYCLE_PERIOD_OVERLAP` | 日期区间重叠 |
| 409 | 1111 | `CYCLE_STATE_INVALID` | 非法状态流转 |
| 409 | 1112 | `CYCLE_CURRENT_CONFLICT` | 并发设置当前周期冲突 |
| 409 | 1113 | `CURRENT_CYCLE_CANNOT_CLOSE` | 当前周期直接关闭 |

- `1202–1206` 由 L3-BPC-SPEC-005 定义，本规格不得占用或改写。

---

## 七、中间件与鉴权

### 7.1 中间件链

```text
authenticate → tenantContext → requirePermission(code) → validateRequest({params,query,body}) → controller
```

- `authenticate`：复用现有实现，不增加 claim。
- `tenantContext`：按 `req.auth.userId` 读取用户记录，要求用户存在且 `tenant_id` 非空，注入 `req.tenant={ tenantId }`；用户不存在 401/1007，缺租户 403/1114。**不在此处校验 `status`**：L3-BPC-REQ-004 FR-5 已明确禁用后 access token 在剩余寿命（≤15 分钟）内仍有效，若在此拦截会与该边界冲突；如需立即失效，另立会话版本机制，本期不做。账号状态在登录/刷新链路校验（401/1010）。禁止从 body/query/header 取租户。
- `requirePermission(code)`：严格按 L3-BPC-SPEC-005 §6.3 第一阶段规则执行——只统计启用角色；含 `super_admin`（`is_built_in=1`）放行；仅 1 个角色且含该码放行；其余 403/1008 + 安全失败审计；不并集、不交集。**Bootstrap 降级**：L3-BPC-SPEC-005 的授权表（迁移 011+）尚未落地时，`permission.service` 只实现「`super_admin` 放行 + 其余 403/1008」；严禁临时在 `roles` 上加权限列或另建一套权限模型。Q-2 裁决后只替换实现。
- `validateRequest`：把 `params`/`query`/`body` 分别替换为 zod 解析结果，schema 默认 `.strict()`；Express 4.21 的 `req.query` 可赋值，无需额外兼容层。

### 7.2 限流与来源校验

- 敏感写接口（重置密码、分配角色、启停用户、角色删除、组织移动、设为当前周期）独立限流：单 IP 10 次/分钟。
- 所有非 GET 的 `/api/system/**` 复用 `createOriginCheck`，挂载点从 `/api/auth` 扩展到 `/api` 的写方法。
- 全局 100 次/分钟限流保持不变。

### 7.3 对 L3-BPC-SPEC-001 的修订点（跨规格契约）

以下改动落在 `server/src/services/auth.service.js`、`controllers/auth.controller.js`、`utils/errors.js`，属 L3-BPC-SPEC-001 的契约范围，需 L3-BPC-SPEC-001 升版至 v1.15 并由 architect 签署后实施：

| 修订点 | 内容 | 触发需求 |
| --- | --- | --- |
| 登录状态校验 | 登录时校验 `users.status='enabled'`，禁用返回 401/1010 | FR-5 |
| 刷新状态校验 | 刷新 token 时同样校验状态，禁用则删除该用户全部 refresh token | FR-5 |
| 禁用/重置吊销 | 复用现有 `refreshTokenRepository.revokeAllByUserId(userId, connection)`，不改 refresh token 机制 | FR-5、FR-6 |
| 登录成功写入 | 更新 `users.last_login_at`，并写登录成功审计（best-effort） | FR-1、FR-53 |
| 登录失败审计 | 未知邮箱与密码错误均写 failure 日志，`actor_user_id` 可为 NULL，禁止记录密码 | FR-53、FR-63 |
| `/api/auth/me` | 按 §6.6 增量扩展，旧字段语义不变 | NFR-7 |

- 上述改动不得改变 access token 15 分钟寿命与 refresh token 轮换语义；L3-BPC-SPEC-001 既有测试必须保持全绿（S4-24）。

---

## 八、审计服务契约

```js
// services/audit.service.js
auditService.append(conn, {
  tenantId, actorUserId, actorEmailSnapshot,
  module, action, targetType, targetId,
  result, before, after, diff,
  ip, userAgent, traceId,
});
```

- 必须传入业务事务的 `conn`；**不接受**脱离事务的调用（登录事件等无业务事务场景例外，best-effort）。
- `diff` 使用业务编码（如权限码、角色码），不用可能变化的内部 ID。
- JSON 键按字母序输出，保证可重复比对。
- 禁止记录 access/refresh token、Cookie、Authorization、密码明文。
- 写入失败：事务内调用抛错并回滚业务；无事务场景捕获后 `logger.error`，不改变原响应。

审计覆盖清单（P0）：登录成功/失败、用户新建/编辑/启停/重置密码/分配角色、角色新建/编辑/启停/删除、权限配置保存（L3-BPC-SPEC-005）、组织新建/编辑/移动/启停/删除、周期新建/编辑/状态/设为当前/删除。

### 8.2 分层落点（供 L3-BPC-SPEC-005 复用）

| 文件 | 职责 | 约束 |
| --- | --- | --- |
| `repositories/user.repository.js` | 用户分页、按租户读取、状态/组织更新、角色引用计数 | 只返回领域对象，不判业务 |
| `repositories/role.repository.js` | 租户内读取、超管角色行 `FOR UPDATE`、基础信息与状态更新、关联用户数 | `base_scope`/`default_dimension_policy`/`config_version` 的更新方法由 L3-BPC-SPEC-005 调用，本规格接口不暴露；删除角色时调用 L3-BPC-SPEC-005 `rolePermissionConfigRepository.removeByRoleId` 同事务清理子表 |
| `repositories/user-role.repository.js` | 分配、整体替换、按角色计数 | 整体替换在事务内先删后插 |
| `repositories/organization.repository.js` | 树读取、路径前缀查询、子树 path/level 批量改写 | 路径由服务层计算，仓储只执行参数化 UPDATE |
| `repositories/budget-cycle.repository.js` | 当前周期互斥、区间重叠校验、状态更新 | 重叠与唯一均由事务 + 唯一索引兜底 |
| `repositories/audit.repository.js` | 插入、按保留期分批删除 | 无 UPDATE 方法 |
| `services/audit.service.js` | 组织事件、计算 diff、事务内追加 | 见 §8 契约 |
| `services/permission.service.js` | 读取启用角色与权限码、实现 L3-BPC-SPEC-005 §6.3 判定 | 中间件不直接访问仓储 |
| `middlewares/{tenant-context,require-permission,validate}.js` | 上下文注入、鉴权、三处校验 | 中间件不含 SQL 与业务规则 |

- 跨规格只读依赖（唯一允许项）：`role.repository` 计算「已配置维度数」时可对 L3-BPC-SPEC-005 的 `role_dimension_rules` 执行 `COUNT(DISTINCT dimension_id)` 只读聚合，必须带 `tenant_id` 条件；写路径仍归 L3-BPC-SPEC-005，本规格不得新增对该表的写方法。

---

## 九、多租户与扩展接缝

按 L3-BPC-REQ-004 FR-67 只预留、不实现：

| 接缝 | 本规格落点 | 约束 |
| --- | --- | --- |
| 租户字段 | 全部新表 `tenant_id` + 组合外键 | 本期固定默认租户 |
| AuthProvider | `users.auth_provider` / `external_subject` | 本期仅 `local`，无外部登录入口 |
| EntitlementService | `services/entitlement.service.js` 接口占位（`isModuleEnabled`） | 恒返回 true，不接计费 |
| ConfigService | `services/config.service.js`，参数按 `scope` 读取 | 本期读默认值，P1 接 `system_params` |
| 生命周期事件 | `domain-events.js`：`tenant.created`、`role.permissions.updated`、`cycle.current.changed` | 进程内同步派发，无 MQ |

---

## 十、前端结构

```text
client/src/
├── api/system/{users,roles,organizations,budget-cycles,audit}.ts
├── stores/system/{user-list,role-list,organization-tree,budget-cycle}.ts
├── types/system/*.ts
└── views/system/
    ├── users/UserManagementView.vue
    ├── roles/RoleManagementView.vue          # 权限入口跳 L3-BPC-SPEC-005 抽屉
    ├── organizations/OrganizationView.vue
    └── budget-cycles/BudgetCycleView.vue
```

- 路由 `meta.permission` 与后端 `requirePermission` 同码；前端隐藏只是体验，后端为最终边界。
- 菜单可见性：`/me` 的 `permissionsDeterminable=false`（多角色且无 `super_admin`）时隐藏系统管理菜单，后端对这些用户仍返回 403/1008；不得用菜单是否可见反推权限，也不得在前端自行合并多角色权限。
- 组织树默认展开根组织及其一级子节点；关键字搜索返回命中节点及祖先链；负责人禁用后保留归属并标记 `leaderStatus='disabled'`。
- 列表页统一：加载/空/错误三态、分页 20/50/100、筛选变化回第 1 页。
- 系统管理菜单与二级菜单纳入三语字典；角色名、组织名、周期名属业务数据不翻译。
- 页签沿用 `useAppTabsStore`；切换语言保持筛选、分页与弹窗状态。

---

## 十一、迁移与种子

| 编号 | 内容 | down |
| --- | --- | --- |
| 004 | `tenants` 建表（含默认租户行）+ `users` 扩展字段与索引 | 删除新增字段与索引、删 `tenants` |
| 005 | `roles`、`user_roles` | 逆序删表 |
| 006 | `organizations` | 删表 |
| 007 | `budget_cycles` | 删表 |
| 008 | `audit_logs` | 删表 |
| 009 | 种子：4 个内置角色、引导管理员（`BOOTSTRAP_ADMIN_EMAIL`） | 删除种子行（保留用户与租户） |
| 010 | `system_params`（P1 建表） | 删表 |

- 不占用或改写 001–003；L3-BPC-SPEC-005 的目录与授权表从 011 起编号。
- 种子管理员不存在或 `BOOTSTRAP_ADMIN_EMAIL` 未配置时，系统管理接口对所有人 403（fail-safe，对应 L3-BPC-REQ-004 A-12）。
- down 为破坏性操作：数据已产生时优先回滚应用版本并保留表。

---

## 十二、测试要点

### 12.1 后端单元/集成

| 编号 | 场景 | 预期 |
| --- | --- | --- |
| S4-01 | 新建用户重复邮箱（含并发） | 409/1002，唯一索引兜底 |
| S4-02 | 禁用用户 | refresh token 全删；登录/刷新 401/1010；access token 15 分钟内仍可用 |
| S4-03 | 禁用自己 | 409/1102，数据不变 |
| S4-04 | 并发禁用最后两名超管 | 恰好一个成功，另一个 409/1101，`super_admin` 角色行锁生效 |
| S4-05 | 重置密码（含操作人密码错误） | 正确时全量吊销会话、审计与响应无明文；`operatorPassword` 错误返回 403/1117 且数据不变 |
| S4-06 | 分配角色为空数组 | 400/1001 |
| S4-07 | 自定义角色使用保留码 | 409/1115；绕过服务层直插被 CHECK 拒绝 |
| S4-08 | 删除被引用角色 | 409/1103 |
| S4-09 | 删除内置角色 / 改内置编码 | 409/1105 |
| S4-10 | 组织移动到自身/后代 | 400/1108 |
| S4-11 | 组织移动到第 11 层 | 400/1109 |
| S4-12 | 组织移动后子树 path/level；新节点 path 含自身 ID | 全部后代同步更新，两步写入在事务内完成且外部不可见 |
| S4-13 | 删除有子节点/有成员组织 | 409/1106、409/1107 |
| S4-14 | 周期区间重叠（含并发） | 409/1110，唯一/锁策略生效 |
| S4-15 | 并发设为当前 | 仅 1 条 `is_current=1`，另一个 409/1112 或幂等成功 |
| S4-16 | 当前周期直接关闭 | 409/1113 |
| S4-17 | 非法状态流转（closed→open） | 409/1111 |
| S4-18 | 审计插入失败 | 业务写入全部回滚 |
| S4-19 | 跨租户读取/写入用户、角色、组织、周期 | 一律 404/1004 |
| S4-20 | 无权限码访问 | 403/1008 + 安全失败审计 |
| S4-21 | 多角色且无 `super_admin` | 403/1008，不并集（对齐 L3-BPC-SPEC-005 T-19b） |
| S4-22 | 禁用角色后成员下一次请求 | 立即失权 |
| S4-23 | `/api/auth/me` | 旧字段不变，新增字段齐全；多角色时 `effectivePermissions=null` |
| S4-24 | 迁移 up/down | 空库与回填库均可执行；001–003 未变；L3-BPC-SPEC-001 认证测试全绿 |
| S4-25 | 禁用 `super_admin` 角色 | 409/1116，角色状态与成员权限均不变 |
| S4-26 | 未知邮箱登录失败 | 生成 failure 审计，`actor_user_id=NULL`，无密码明文 |
| S4-27 | 并发新建重叠周期 | 仅 1 条成功，另一条 409/1110，`tenants` 行锁生效 |
| S4-28 | 删除已配置权限的自定义角色 | 成功，L3-BPC-SPEC-005 四张子表关联行同事务清理，审计记录清理行数 |
| S4-29 | 阶段 1（L3-BPC-SPEC-005 未迁移）访问系统管理 | 仅 `super_admin` 放行，其余 403/1008，且未新增临时权限表 |
| S4-30 | 性能基线：1000 节点组织树、1 万用户列表 | 组织树 P95 < 500ms；列表 P95 < 300ms（`pageSize=20`，含角色聚合） |
| S4-31 | 权限拒绝、最后管理员保护、周期冲突 | 各记一条 warn 结构化日志，字段含 `code`/`module`/`tenantId`，不含 token、Cookie、密码 |

> 依赖数据库的用例（S4-01/04/12/14/15/18/19/21/27/28）必须通过 `RUN_DB_TESTS=1` 显式开启，不进入默认测试 glob；纯单元与 HTTP 层用例默认执行。

### 12.2 前端

- 菜单可见性由权限派生；无权限直接访问路由跳 403。
- 用户/角色/周期列表分页、筛选回第 1 页、空态与错误态。
- 组织树展开收起、搜索定位祖先链、禁止移动提示。
- 周期状态按钮按状态机禁用；当前周期展示唯一标识。
- 三语无 key 原文残留；组织树与弹窗键盘可操作。

---

## 十三、分阶段实施

| 阶段 | 内容 |
| --- | --- |
| 0 | 评审本规格与 L3-BPC-SPEC-005；确认所有权表与保留码清单 |
| 1 | 迁移 004–009 + 种子；`tenantContext`；`requirePermission` 阶段 1 降级（仅 `super_admin` 放行）；`validateRequest`；审计服务 |
| 2 | 用户管理接口与页面；审计接入 |
| 3 | 角色 CRUD（权限配置入口对接 L3-BPC-SPEC-005）；L3-BPC-SPEC-005 迁移落地后接入能力码判定与维度数；接口未就绪期间「权限」按钮置灰并提示「权限配置尚未启用」，禁止直接跳转或 404 |
| 4 | 组织架构接口与页面 |
| 5 | 预算周期接口与页面；`cycle.current.changed` 事件 |
| 6 | `/api/auth/me` 扩展、菜单可见性联动、三语与回归 |
| 7（P1） | 系统参数落地、审计查询与导出、审批流配置（后两者需阶段二补丁规格，见 §5.8） |

---

## 十四、风险与应对

| 风险 | 等级 | 应对 |
| --- | --- | --- |
| 最后一名超管被并发禁用 | P0 | 以 `super_admin` 角色行锁为互斥点，锁内统计 |
| 审计与业务不同事务导致不可追溯 | P0 | 强制传入业务 conn，故障注入测试 |
| 组织移动与新增并发导致路径错乱 | P0 | 按 §6.2 全局锁顺序先锁 `tenants` 行，再锁被移动节点与新父节点；路径前缀改写 |
| 双当前周期 | P0 | 生成列 + 唯一索引，服务层事务兜底 |
| 与 L3-BPC-SPEC-005 表/权限所有权重叠 | P0 | 以本文 §5、L3-BPC-SPEC-005 §8.1 为准，评审时逐表签字 |
| `validateRequest` 替换 query 引发兼容问题 | P1 | Express 4.21 `req.query` 可赋值；单测覆盖空查询与数组参数 |
| 禁用到 access token 过期窗口（≤15 分钟） | P1 | 已在文档与页面提示中显式声明 |
| 10000 用户量级列表变慢 | P1 | 覆盖索引 + 上限 100 分页；P95 < 300ms 验收 |

---

## 十五、待确认项

1. 是否同意 `base_scope`/`default_dimension_policy`/`config_version` 仅由 L3-BPC-SPEC-005 的整体保存接口写入（角色基础信息接口不接受这些字段）？
2. 是否同意四个保留角色码的数据库 CHECK 方案，并禁止后续自定义角色复用？
3. 引导管理员种子未执行时，系统管理接口对所有用户 403 的 fail-safe 是否符合预期？
4. 组织最大层级 10、路径字段上限 500 是否满足未来组织规模？
5. 审计保留 180 天、清理批大小 1000 是否可接受；是否需要同时保留登录日志与操作日志分表？
6. P1 的 `system_params` 是否本期建表（只读消费）还是完全推迟到阶段二？

---

## 十六、变更记录

| 日期 | 版本 | 说明 |
| --- | --- | --- |
| 2026-12-18 | v1.0 | 初稿：补齐 L3-BPC-REVIEW-005 P0-1 缺失的前置规格，定义系统管理 7 模块所有权、P0 四模块数据模型与接口、租户上下文与 `requirePermission`（对齐 L3-BPC-SPEC-005 §6.3）、审计同事务契约、迁移 004–010、测试要点与阶段划分；P1 三模块只定义契约与表结构。 |
| 2026-12-18 | v1.1 | 闭环 L3-BPC-REVIEW-004 的 9 项 P1：① 补 `uk_users_tenant_id_id` 使组合外键可建；② `organizations.path` 改为同事务两步写入；③ 新增 `tenants` 表作租户级互斥点并修正周期重叠加锁对象，同时定义全局锁顺序；④ `audit_logs.actor_user_id` 改为可空以支持未知邮箱登录失败审计；⑤ 角色删除同事务清理 L3-BPC-SPEC-005 权限子表；⑥ `requirePermission` 增加阶段 1 bootstrap 降级；⑦ 禁止禁用 `super_admin` 角色（1116）；⑧ 重置密码增加操作人二次校验（1117）；⑨ 新增 §7.3 声明对 L3-BPC-SPEC-001 的修订点并要求升版 v1.15。测试新增 S4-25～S4-29。 |
| 2026-12-18 | v1.2 | 清理 L3-BPC-REVIEW-004 的 11 项 P2：① `users.status` 补 CHECK，显示名必填改由 zod 强制；② 新增组织引用必须启用；③ 新增角色引用必须同租户且启用；④ 明确 `memberCount` 为直属用户数、`keyword` 命中与祖先标记语义；⑤ §5 声明 MySQL 最低 8.0.16 与迁移版本校验；⑥ 周期状态重复提交幂等 200；⑦ 固定 `module` 枚举并说明登录/操作日志分流；⑧ 审计保留期改读 `ConfigService`；⑨ 新增性能与 warn 日志测试 S4-30/S4-31；⑩ 标注 `RUN_DB_TESTS=1` 的集成用例范围；⑪ 多角色不可判定时隐藏系统管理菜单。 |
| 2026-12-18 | v1.3 | 闭环 L3-BPC-REVIEW-006：① 新增附录 A 系统管理权限码清单作为种子唯一来源（含 `role:assign-perm`）；② 新增 1118 `REFERENCE_INVALID`，组织/角色/负责人引用无效不再借用 1205；③ 声明角色列表维度数的跨规格只读依赖；④ 阶段 3 明确「权限」按钮灰置文案。 |
| 2026-12-18 | v1.4 | 编码规则统一：角色、组织、预算周期三类编码改为「字母、数字、下划线、连字符，2–50 字符，以字母或数字开头，区分大小写」，取消仅小写限制（用户确认允许大写字母开头）；保留码判定改为忽略大小写。前端表单规则常显与失焦即时校验同步。 |

---

## 附录 A 系统管理权限码清单（种子唯一来源）

> 本附录是权限目录种子的唯一权威来源。L3-BPC-SPEC-005 的目录种子在此基础上补充字段目录与业务维度目录，不得另行定义模块/菜单/操作码。码一经发布不得改名；新增码必须新增迁移，禁止改写历史种子。

### A.1 模块与菜单

| 模块码 | 菜单码 |
| --- | --- |
| `system.manage` | `system.users`、`system.roles`、`system.orgs`、`system.cycles`、`system.params`、`system.audit` |

### A.2 操作码

| 菜单码 | 操作码 | 使用位置 |
| --- | --- | --- |
| `system.users` | `user:read`、`user:create`、`user:update`、`user:reset-password` | §6.2 |
| `system.roles` | `role:read`、`role:create`、`role:update`、`role:delete`、`role:assign-perm` | §6.3；`role:assign-perm` 由 L3-BPC-SPEC-005 §5.2/§7.1 消费 |
| `system.orgs` | `org:read`、`org:create`、`org:update`、`org:move`、`org:status`、`org:delete` | §6.4 |
| `system.cycles` | `cycle:read`、`cycle:create`、`cycle:update`、`cycle:delete`、`cycle:status`、`cycle:set-current` | §6.5 |
| `system.params` | `param:read`、`param:update` | P1 模块，接口开放时启用 |
| `system.audit` | `audit:read` | P1 模块，接口开放时启用 |

### A.3 规则

1. `role:assign-perm` 登记在本附录，禁止在 L3-BPC-SPEC-005 另行定义同码或改名。
2. `param:*`、`audit:read` 可随迁移先建码，但在 P1 模块接口开放前不授予任何内置角色。
3. `super_admin` 不受权限码判定（L3-BPC-SPEC-005 §6.3 例外）；其余内置角色按最小集合授予。
4. 码表变更必须同时更新 L3-BPC-SPEC-005 §9.1 种子、前端路由 `meta.permission` 与本附录；三处不一致按 P0 处理。
5. 操作码命名沿用 `资源:动作`，不得出现 `system.manage.user.create` 这类层级码。
