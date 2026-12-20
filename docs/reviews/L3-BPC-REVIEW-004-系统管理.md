# L3-BPC-REVIEW-004 规格评审：L3-BPC-SPEC-004 系统管理

## 一、评审元信息

| 项目 | 内容 |
| --- | --- |
| 评审编号 | L3-BPC-REVIEW-004（系统管理；与 L3-BPC-REVIEW-004-auth 为不同对象） |
| 评审对象 | `docs/specs/L3-BPC-SPEC-004-系统管理.md` v1.0（状态：草稿待评审） |
| 关联需求 | L3-BPC-REQ-004 系统管理 v1.1（284 行，67 条 FR + 12 条 NFR + 18 条验收）、L3-BPC-REQ-005 v1.0、L3-BPC-REQ-001 v1.13、L3-BPC-REQ-003 v1.8 |
| 关联规格 | L3-BPC-SPEC-001 v1.14、L3-BPC-SPEC-005 v1.2 |
| 评审日期 | 2026-12-18 |
| 评审方式 | 纯静态审查：逐条比对需求、跨规格契约与现有源码；未执行迁移、构建或测试 |

## 二、证据核对

| L3-BPC-SPEC-004 断言 | 源码/规格事实 | 结论 |
| --- | --- | --- |
| `users` 现有 id/email/password_hash/created_at/updated_at，`uk_users_email`（§2.1、§5.1） | `server/migrations/001_create_users.sql:4-14`，email VARCHAR(320)，仅 1 个唯一索引 | 属实 |
| 复用 refresh token 全量吊销（§2.1） | `server/src/services/auth.service.js:103,112` 调用 `revokeAllByUserId(userId, connection)` | 属实，可复用 |
| 事务、校验、错误码、限流现状（§2.1） | `pool.js:18-32`、`validate.js:3-14`、`errors.js:1-12`、`app.js:20,42-56` | 属实 |
| 迁移 001–003 已被占用（§11） | `server/migrations/` 实存 001/002/003 | 属实，004–010 可用 |
| L3-BPC-SPEC-005 的审计字段要求（§5.6 与 L3-BPC-SPEC-005 §8.5） | 两处字段逐项一致（含 `actor_email_snapshot`、`diff_json`、`trace_id`） | 属实，无分歧 |
| L3-BPC-SPEC-005 依赖 `roles(tenant_id,id)`（§5.2） | L3-BPC-SPEC-005 §8.1 要求同一索引 | 属实 |
| L3-BPC-SPEC-005 子表外键（§5.3 组合外键） | L3-BPC-SPEC-005 全文**无** `ON DELETE` / `FOREIGN KEY` 声明 | 存在缺口，见 P1-5 |

## 三、总体结论

**有条件通过（P0=0 / P1=9 / P2=11）。**

无 P0：规格分层、事务边界、审计不可篡改、租户隔离与跨规格所有权划分均正确，未发现安全或完整性层面的致命设计。

P1 集中在**数据模型可执行性**与**跨规格边界**：4 处 DDL/事务设计按现文写法无法落地，1 处跨规格级联缺失，1 处阶段计划与迁移顺序冲突，2 处锁死/越权保护缺口。这些必须在进入编码前修订，否则第一条迁移就会失败。

## 四、P1 问题

### P1-1 `user_roles` 组合外键缺父表唯一索引，迁移无法执行

- **位置**：L3-BPC-SPEC-004 `:176`；`:148`
- **证据**：`user_roles` 声明"组合外键指向 `users(tenant_id,id)`"，但 §5.1 只保留 `uk_users_email(email)` 并新增 `idx_users_tenant_status`、`idx_users_tenant_org`，**未建** `uk_users_tenant_id_id(tenant_id, id)`。MySQL 组合外键要求父列存在唯一索引，`001_create_users.sql:4-14` 也没有。`roles`/`organizations` 都补了该索引，唯 `users` 遗漏。
- **影响**：迁移 005 建 `user_roles` 直接报 `errno 1822`，整条迁移链失败。
- **建议**：§5.1 增加 `UNIQUE KEY uk_users_tenant_id_id(tenant_id, id)`；或在 §5.3 改为单列外键 + 服务层租户校验并说明取舍。同时与 L3-BPC-SPEC-005 P2-2 一并修订。

### P1-2 `organizations.path` 的"含自身 ID"与 NOT NULL 插入时序矛盾

- **位置**：L3-BPC-SPEC-004 `:192`、§5.4 约束说明（`:198` 附近）
- **证据**：`path VARCHAR(500) NOT NULL`，语义为 `/1/5/12/` 且"由服务端在插入时生成（父 path + 自身 ID）"，同时"不接受前端传入"。自身 ID 由 AUTO_INCREMENT 在 INSERT 时分配，NOT NULL 又禁止先插后补。
- **影响**：新节点无法一次插入；若实现者先插空串再 UPDATE，则 path 在事务内短暂失真，且 `idx_organizations_tenant_path` 上会留下无效值。
- **建议**：明确两步写入——INSERT 时 `path = 父 path`（NOT NULL 已满足）→ 同事务 `UPDATE ... SET path = CONCAT(父path, id, '/')`；或改为 `path` 允许 NULL 并在同事务回填，配 `chk` 校验非空。二者择一写入 §5.4，并在 S4-12 增加"新节点 path 含自身 ID"断言。

### P1-3 周期区间重叠校验缺少租户级互斥点，并发可插入重叠区间

- **位置**：L3-BPC-SPEC-004 `:331`、`:322`
- **证据**：规格要求"对同租户 `is_current` 行加锁，避免并发插入重叠区间"。新建周期是草稿（`is_current=0`），`is_current` 行可能根本不存在，锁不到任何行；且规格与 §9 都没有定义 `tenants` 表，没有稳定的租户级互斥行。两个并发草稿插入互不可见，重叠校验双双通过。
- **影响**：NFR-4 与验收 10（重叠被拦截）在并发下不成立。
- **建议**：新增最小 `tenants` 表（id/code/name/status，迁移 004），以 `SELECT ... FROM tenants WHERE id=? FOR UPDATE` 作为租户级互斥点，供周期重叠、组织移动、最后管理员守卫共用；或退一步声明"REPEATABLE READ + `idx_budget_cycles_tenant_start(tenant_id,start_date)` 范围锁"，并给出对应测试。前者更稳。

### P1-4 `audit_logs.actor_user_id NOT NULL` 无法记录登录失败审计

- **位置**：L3-BPC-SPEC-004 `:222`、§8 契约（`:413-417`）、FR-53/验收 14
- **证据**：登录失败时邮箱可能不存在，无 `user_id`；L3-BPC-REQ-004 FR-53 与验收 14 明确要求记录失败登录，且 NFR-2 归入 best-effort。
- **影响**：要么插入失败（NOT NULL），要么实现者被迫伪造 ID，两种都违反 FR-53/FR-58。
- **建议**：改为 `actor_user_id BIGINT UNSIGNED NULL` + `actor_email_snapshot` 必填；在 §5.6 注明"未知账号失败登录时 `actor_user_id=NULL`，以邮箱快照定位"，并把该语义写入 S4 测试。

### P1-5 删除自定义角色会撞上 L3-BPC-SPEC-005 授权表的 RESTRICT 外键

- **位置**：L3-BPC-SPEC-004 `:298`（`DELETE /:roleId`）、§8.2；L3-BPC-SPEC-005 §8.3/§8.4
- **证据**：L3-BPC-SPEC-005 全文无 `ON DELETE CASCADE`/`FOREIGN KEY` 声明，其功能权限、字段权限、维度规则子表均引用 `roles(tenant_id,id)`。MySQL 默认 RESTRICT，角色只要曾保存过权限配置，`DELETE roles` 必然失败；L3-BPC-SPEC-004 的守卫只覆盖"被用户引用"（409/1103），未覆盖"被权限配置引用"。
- **影响**：角色删除功能对已配置权限的角色 100% 不可用，且报错为 500 级外键错误而非明确业务码。
- **建议**：二选一并落到两规格：① L3-BPC-SPEC-005 显式声明子表 `ON DELETE CASCADE`；② L3-BPC-SPEC-004 删除角色时同事务清理 L3-BPC-SPEC-005 四张子表中的关联行（由 L3-BPC-SPEC-005 提供 `roleConfigRepository.removeByRoleId(conn, tenantId, roleId)`）。推荐 ②，审计可记录被清理的行数。

### P1-6 阶段 1 的 `requirePermission` 依赖尚未迁移的 L3-BPC-SPEC-005 权限表

- **位置**：L3-BPC-SPEC-004 §7.1（`:398`）、§13 阶段 1（`:546`）；L3-BPC-SPEC-005 §9.1（迁移从 011 起）
- **证据**：`requirePermission` 需读取角色已授权的能力码，来源是 L3-BPC-SPEC-005 的 `role_action_permissions`；而 L3-BPC-SPEC-005 表在 L3-BPC-SPEC-004 的 004–010 之后才建，阶段 1 时这些表不存在。
- **影响**：阶段 1 无法交付可用鉴权，实施者可能临时在 `roles` 上加权限列，造成两套权限模型并存——正是 L3-BPC-SPEC-004 §1.4 阻断项所禁止的。
- **建议**：在 §7.1 明确 bootstrap 降级：阶段 1 仅实现"`super_admin` 放行 + 其余一律 403/1008"，能力码判定在 L3-BPC-SPEC-005 迁移落地后接入；`GET /roles` 的"已配置维度数"在阶段 3 前返回 `null` 而非 0，避免误导。

### P1-7 内置 `super_admin` 角色可被 `PATCH /status` 禁用，导致全站锁死

- **位置**：L3-BPC-SPEC-004 §6.3（`:290-302`）、FR-15
- **证据**：§6.3 只保护"不可删除、不可改编码"，且声明 `base_scope` 只能走 L3-BPC-SPEC-005；`PATCH /:roleId/status` 对内置角色完全开放。L3-BPC-REQ-004 FR-15 的保护清单是"不可删除、不可改编码与基础范围"，未提状态，但禁用 `super_admin` 的后果比删除更严重：全部超管成员立即失权，且无人能再进入系统管理恢复。
- **影响**：一条请求即可让租户永久失去管理入口，只能改库恢复。
- **建议**：`super_admin` 角色禁止禁用（409/1105 或新增 `SUPER_ADMIN_ROLE_PROTECTED`），并追加测试 S4-25；若要保留禁用能力，必须配套"最后一名启用超管所在角色不可禁用"的守卫。

### P1-8 重置密码缺少操作人二次校验

- **位置**：L3-BPC-SPEC-004 §6.2（`:280` 附近，`POST /:userId/password-reset`）
- **证据**：请求体只有 `{ password, confirmPassword }`；`docs/specs` 安全规范要求"敏感操作必须二次校验（改密码、改绑定手机）"，FR-6 的"二次确认"指的是新密码重复输入，不是操作人身份复核。
- **影响**：管理员 access token 被盗后可直接改任意账号密码并接管，限流（10 次/分钟）不构成身份校验。
- **建议**：请求体增加 `operatorPassword`（或短期 re-auth token），服务端 bcrypt 校验操作人密码，失败记安全失败审计；同步补 S4 测试与 §7.2 限流说明。

### P1-9 对 L3-BPC-SPEC-001 的认证修订点未声明归属

- **位置**：L3-BPC-SPEC-004 §2.1、§6.2 约束、§6.6、验收 4/14；L3-BPC-SPEC-001 v1.14
- **证据**：FR-5 要求"登录与刷新校验账号状态"、FR-6/FR-5 要求吊销会话、`users.last_login_at` 需在登录成功时写入、`/api/auth/me` 需扩展。这些全部落在 `auth.service.js` 与 `auth.controller.js`，属 L3-BPC-SPEC-001 的契约范围，但 L3-BPC-SPEC-004 无"对 L3-BPC-SPEC-001 的修订"章节，也未要求 L3-BPC-SPEC-001 升版。
- **影响**：实施者会在无规格覆盖的情况下改认证代码；`/api/auth/me` 的兼容性（NFR-7）缺少可追溯的契约变更记录。
- **建议**：新增 §"对 L3-BPC-SPEC-001 的修订点"，列明：登录/刷新增加状态校验（401/1010）、禁用与重置密码复用 `revokeAllByUserId`、登录成功写 `last_login_at` 与登录审计、`/me` 新增字段；并明确 L3-BPC-SPEC-001 需升版至 v1.15 由 architect 签署。

## 五、P2 问题

| 编号 | 问题 | 证据/位置 | 建议 |
| --- | --- | --- | --- |
| P2-1 | `users.status` 无 CHECK 约束；`display_name NOT NULL DEFAULT ''` 与 FR-3"显示名必填"不一致 | `:140-148` | 补 `chk_users_status`；显示名必填由 zod 强制，DB 默认值仅兜底并注明 |
| P2-2 | 新建/编辑用户未要求校验 `organizationId` 为启用组织 | `:276` vs FR-24 | 明确"传组织时必须是同租户启用组织，否则 400/1205" |
| P2-3 | 分配角色未要求校验角色属本租户且为启用状态 | `:286` | 补校验与对应错误码，避免把禁用角色分配给新用户 |
| P2-4 | 组织树 `memberCount` 口径（直属/含下级）未定义；keyword 命中祖先链未见响应字段 | §6.4 `:308-316` | 明确口径，并声明响应沿用完整节点结构、过滤只影响返回集合 |
| P2-5 | CHECK 约束生效需 MySQL ≥ 8.0.16，规格未声明最低小版本 | `:165-167`、§5 通用要求 | 在 §5 开头注明最低 8.0.16，或提供等价触发器方案 |
| P2-6 | `POST /:cycleId/status` 同状态重复提交语义未定义（幂等 200 / 409/1111） | `:325` | 明确幂等或报错，并写进测试 |
| P2-7 | "登录日志/操作日志两栏"缺分类约定，仅给出 `system.role` 示例 | `:217-236`、FR-53 | 在 §5.6 固定 `module` 命名（如 `auth.login`）供 P1 查询侧分流 |
| P2-8 | FR-57"保留期可由平台级参数调整"未与 ConfigService 关联，180 天为硬编码 | `:235`、§9 | 声明保留期读取 `ConfigService.get('audit.retentionDays')`，默认 180 |
| P2-9 | NFR-3 性能指标、NFR-9 warn 日志要求未进入 §12 测试要点 | §12.1 | 补组织树 1000 节点 < 500ms、列表 P95 < 300ms 及"权限拒绝/最后管理员/周期冲突记 warn"的断言 |
| P2-10 | NFR-11 未写明数据库集成测试需 `RUN_DB_TESTS=1` 开关 | §12.1 | 按项目既有约定补充，避免默认测试串跑库 |
| P2-11 | 多角色且无 `super_admin` 的用户 `effectivePermissions=null`，但 FR-61 的菜单可见性未定义此时行为 | §6.6 `:334-358` | 明确 `permissionsDeterminable=false` 时隐藏系统管理菜单（后端仍 403），避免"菜单可见但全 403" |

## 六、L3-BPC-REQ-004 覆盖核对

| 模块 | 覆盖 |
| --- | --- |
| 用户管理 FR-1～FR-10 | 9/10 完整；FR-6 部分（缺操作人二次校验，P1-8） |
| 角色与权限 FR-11～FR-19 | 完整；权限配置部分指向 L3-BPC-SPEC-005，所有权清晰 |
| 组织架构 FR-20～FR-28 | 8/9；FR-24 部分（缺"禁用组织不可选"，P2-2） |
| 预算周期 FR-29～FR-37 | 完整；FR-34/FR-35 一致 |
| 审批流 FR-38～FR-45（P1） | 显式延后到阶段二补丁规格（§5.8），未越权定义 |
| 系统参数 FR-46～FR-52（P1） | 表结构与 ConfigService 接缝已定义，接口延后 |
| 日志审计 FR-53～FR-60 | 写入 6/8；FR-57 参数化保留期、FR-53 分类命名部分（P2-7/P2-8）；查询类按 P1 延后 |
| 横切 FR-61～FR-67 | 完整，§9 恰好对应 REQ 引用的"L3-BPC-SPEC-004 §9 接缝" |
| NFR-1～NFR-12 | 10/12 完整；NFR-3、NFR-9、NFR-11 部分（P2-9/P2-10） |

合计：67 条 FR 中 62 条完整、5 条部分；P1 模块的"只定义不实现"处理与 REQ §1.1 分期一致，未越界。

## 七、已核实的优点（避免后续误改）

1. 所有权划分干净：角色基础信息与数据范围写入路径分离（§6.3 明确 `base_scope` 仅 L3-BPC-SPEC-005 可写），消除了双写冲突。
2. `super_admin` 角色行作最后管理员守卫的互斥锁（§6.2），与"不新增中间件、不走分布式锁"的约束一致。
3. `budget_cycles` 生成列 + 唯一索引根除双当前周期（§5.5），比纯服务层校验更可靠。
4. 审计同事务、失败回滚（§8），且明确禁止记录 token/Cookie/密码，符合 FR-58/FR-63。
5. `tenantContext` 不校验 `status` 的取舍有据可依（对齐 FR-5 的 15 分钟边界），未与验收 4 冲突。
6. 阶段 7/P1 明确"不按需求表直接建表"，避免用需求描述当设计。

## 八、未验证项

1. 未执行迁移、接口或测试；所有结论为静态判断。
2. 未核对 L3-BPC-REQ-003/L3-BPC-SPEC-003 的菜单与路由契约细节（仅按 L3-BPC-REQ-004 FR-61/FR-65 对照）。
3. 未验证 MySQL 实例版本是否 ≥ 8.0.16，故 P2-5 未定级为 P1。
4. 无 Git 元数据，未做 diff 级禁区核查；本次仅读取文件，未修改 L3-BPC-SPEC-004。

## 九、结论与后续动作

1. **architect**：修订 P1-1～P1-9 后升 v1.1 并提交复审；P1-1/P1-5 需与 L3-BPC-SPEC-005 同批改，保证两规格索引与外键一致。
2. **backend-dev**：P1-1～P1-6 未闭环前不得编写迁移 004–010；阶段 1 只能按 P1-6 的 bootstrap 降级实现。
3. **test-writer**：新增 S4-25（禁用 `super_admin` 角色被拒）、S4-26（未知邮箱登录失败审计落库）、S4-27（并发插入重叠周期）、S4-28（删除已配置权限的自定义角色）。
4. **状态**：L3-BPC-SPEC-004 维持"草稿（待评审）"；L3-BPC-SPEC-005 同样继续阻塞，二者需同批评审通过后方可进入编码。

## 十、P1 闭环复核补记（2026-12-18，L3-BPC-SPEC-004 v1.1 / L3-BPC-SPEC-005 v1.3）

> 本节为出具报告后的补记，不改变第一～九章历史结论；P1 计数由 9 降为 0，但两规格仍为"草稿（待评审）"。

### 10.1 逐项闭环

| 原问题 | 修订落点 | 状态 |
| --- | --- | --- |
| P1-1 组合外键缺父表唯一索引 | §5.1 增加 `uk_users_tenant_id_id(tenant_id, id)`，并注明缺失时的 errno 1822 | 已闭环 |
| P1-2 `path` 时序矛盾 | §5.4 明确同事务两步写入（先父路径，回填自身 ID），S4-12 增加断言 | 已闭环 |
| P1-3 周期重叠缺互斥点 | 新增 §5.0 `tenants`（迁移 004，含默认租户行）作租户级互斥点；§6.5 改为锁租户行；§6.2 定义全局锁顺序 | 已闭环 |
| P1-4 登录失败无法审计 | §5.6 `actor_user_id` 改为可空 + 邮箱快照定位；新增 S4-26 | 已闭环 |
| P1-5 删除角色撞 RESTRICT 外键 | §6.3 定义删除事务并调用 `rolePermissionConfigRepository.removeByRoleId`；L3-BPC-SPEC-005 §8.4 增加该级联契约（v1.3）；新增 S4-28 | 已闭环（双规格） |
| P1-6 阶段 1 依赖未迁移表 | §7.1 增加 bootstrap 降级（仅 `super_admin` 放行）；§13 阶段 1/3 调整；§6.3 维度数返回 `null`；新增 S4-29 | 已闭环 |
| P1-7 `super_admin` 可被禁用 | §6.3 禁止禁用（409/1116）；错误码表新增 1116；新增 S4-25 | 已闭环 |
| P1-8 重置密码缺二次校验 | §6.2 请求体增加 `operatorPassword`、bcrypt 校验与 403/1117；S4-05 扩展 | 已闭环 |
| P1-9 对 L3-BPC-SPEC-001 修订点无归属 | 新增 §7.3，列明登录/刷新状态校验、吊销复用、`last_login_at`、登录审计、`/me` 扩展，并要求 L3-BPC-SPEC-001 升 v1.15 | 已闭环 |

### 10.2 交叉一致性

- `tenants`（迁移 004）与 L3-BPC-SPEC-005 §9.1"004–010 由 L3-BPC-SPEC-004 占用"不冲突，编号未变。
- `roles`/`organizations` 的 `(tenant_id,id)` 唯一索引、`users` 新增索引与 L3-BPC-SPEC-005 §8.1 的引用要求一致。
- 角色删除级联方法名、事务连接参数约定在 L3-BPC-SPEC-004 §6.3/§8.2 与 L3-BPC-SPEC-005 §8.4 中同名同签名。

### 10.3 未闭环（当时）

- P2-1～P2-11 当时全部保留，已在 v1.2 清理，见第十一章。
- 两规格均未评审通过；L3-BPC-SPEC-001 当时缺 v1.15，现已出具（待评审）。

## 十一、P2 清理补记（2026-12-18，L3-BPC-SPEC-004 v1.2）

> P2 计数由 11 降为 0；本节仅记录落点，不改变历史结论。

| 原编号 | 处置 | 落点 |
| --- | --- | --- |
| P2-1 | `users.status` 补 `chk_users_status`；显示名必填改由 zod 强制，DB 默认值仅兼容存量行 | §5.1 |
| P2-2 | 新增组织引用校验：必须同租户且 `status='enabled'`，否则 400/1205 | §6.2 |
| P2-3 | 新增角色引用校验：`roleIds` 必须同租户且启用，逐项列出非法 ID | §6.2 |
| P2-4 | `memberCount` 明确为直属用户数（含禁用）；`keyword` 命中节点 `matched=true`、祖先 `matched=false`，仅保留命中分支 | §6.4 |
| P2-5 | §5 统一要求声明 MySQL 最低 8.0.16，迁移 004 启动校验版本并 fail fast | §5 |
| P2-6 | 周期同状态重复提交幂等 200，不重复写审计、不更新 `updated_at`；仅非法流转 409/1111 | §6.5 |
| P2-7 | 固定 `module` 枚举（`auth.login`/`system.*`），登录日志按 `module='auth.login'` 分流，不另设分类字段 | §5.6 |
| P2-8 | 保留期改读 `ConfigService.get('audit.retentionDays')`（30–3650，默认 180），读取失败用默认值并 warn | §5.6 |
| P2-9 | 新增 S4-30（组织树/列表性能基线）与 S4-31（权限拒绝/最后管理员/周期冲突的 warn 日志） | §12.1 |
| P2-10 | 标注依赖数据库的用例需 `RUN_DB_TESTS=1`，不进入默认测试 glob | §12.1 |
| P2-11 | `permissionsDeterminable=false` 时隐藏系统管理菜单，后端仍 403；禁止前端合并多角色权限 | §10 |

### 11.1 复核结论

- L3-BPC-SPEC-004 升 v1.2，L3-BPC-REVIEW-004 的 P0/P1/P2 全部闭环。
- 版本引用已同步：L3-BPC-SPEC-001 v1.15 与 L3-BPC-SPEC-005 v1.3 的前置依赖均指向 L3-BPC-SPEC-004 v1.2。
- 状态仍为"草稿（待评审）"：闭环只代表问题已修订，不代表批准实施。
- 另需注意：L3-BPC-REVIEW-005 自身仍有 P2 项未清，与本次范围无关。
