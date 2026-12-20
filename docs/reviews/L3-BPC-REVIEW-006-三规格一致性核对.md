# L3-BPC-REVIEW-006 三规格交叉一致性核对

## 一、元信息

| 项目 | 内容 |
| --- | --- |
| 核对编号 | L3-BPC-REVIEW-006 |
| 对象 | L3-BPC-SPEC-001 用户注册 v1.15、L3-BPC-SPEC-004 系统管理 v1.2、L3-BPC-SPEC-005 角色权限配置 v1.5 |
| 目的 | 编码/签署前的最后一致性检查：版本引用、表所有权、迁移编号、错误码、接口字段、枚举、审计契约、权限码 |
| 方式 | 纯静态交叉比对；未执行迁移、构建或测试 |
| 日期 | 2026-12-18 |
| 结论 | **可以进入评审签署，但需先处置 2 项 P1**；P2 可随签署一并记录 |

## 二、通过项

| 维度 | 核对结果 | 证据 |
| --- | --- | --- |
| 版本引用 | 三向一致：L3-BPC-SPEC-001 v1.15 ↔ L3-BPC-SPEC-004 v1.2 ↔ L3-BPC-SPEC-005 v1.5 | L3-BPC-SPEC-001 `:4`、L3-BPC-SPEC-004 `:4`、L3-BPC-SPEC-005 `:5` |
| 迁移编号 | 001–003 已占用；L3-BPC-SPEC-004 占 004–010；L3-BPC-SPEC-005 从 011 起；无重叠、无改写历史 | L3-BPC-SPEC-004 `:67`、`:539`；L3-BPC-SPEC-005 `:793` |
| 表所有权 | `users`→001/004、`roles`/`user_roles`/`organizations`/`audit_logs`/`tenants`→004、权限目录与授权表→005；无同一张表两处建表 | L3-BPC-SPEC-005 `:673-680`；L3-BPC-SPEC-004 §5.0–5.6 |
| `roles` 契约 | 字段、三个 CHECK、保留码 CHECK、两个唯一索引两规格完全一致 | L3-BPC-SPEC-004 §5.2；L3-BPC-SPEC-005 §8.1 |
| 组合外键前提 | 父表 `(tenant_id,id)` 唯一索引在 L3-BPC-SPEC-004（users/roles/organizations）与 L3-BPC-SPEC-005（目录/维度表）均已要求 | L3-BPC-SPEC-004 §5.1；L3-BPC-SPEC-005 §8.2/§8.4 |
| 审计契约 | 字段集（含 `actor_user_id` 可空、`actor_email_snapshot`、`diff_json`、`trace_id`）、`module='system.role'`、`action='role.permission.update'`、同事务 `append(conn,...)` 三方一致 | L3-BPC-SPEC-004 §5.6/§8；L3-BPC-SPEC-005 §8.5、`:782` |
| `/me` 契约 | 字段名、`effectivePermissions` 仅可判定场景返回数组、`id` 为 number 的约定，L3-BPC-SPEC-001 与 L3-BPC-SPEC-004 完全一致 | L3-BPC-SPEC-001 `:474` 附近 §3.8；L3-BPC-SPEC-004 §6.6 |
| `requirePermission` | 语义单一来源（L3-BPC-SPEC-005 §6.3），L3-BPC-SPEC-004 只引用不重述；阶段 1 bootstrap 降级已定义 | L3-BPC-SPEC-004 §7.1；L3-BPC-SPEC-005 §6.3 |
| 账号状态 | `disabled` 登录/刷新返回 401/1010，`/me` 不拦截；吊销复用 `revokeAllByUserId` | L3-BPC-SPEC-001 §3.3/§3.4/§3.8；L3-BPC-SPEC-004 §7.3 |
| 错误码段位 | 1001–1010（L3-BPC-SPEC-001）、1101–1117（L3-BPC-SPEC-004）、1202–1208（L3-BPC-SPEC-005），段位不重叠；413 仅 L3-BPC-SPEC-005 用 1207 | 三规格错误码表 |
| 状态枚举 | `status` 统一 `enabled/disabled`；周期状态 `draft/open/locked/closed` 不与角色状态混用 | L3-BPC-SPEC-004 §5.1/§5.5 |
| body 上限 | 仅保存路由 256KB 且要求先于全局 10KB 注册，其他接口不放大的表述两处一致 | L3-BPC-SPEC-005 §7.6；L3-BPC-SPEC-004 `:65` |

## 三、发现项

### P1-1 权限码注册表缺少单一来源

- **证据**：L3-BPC-SPEC-004 的接口逐个使用 `user:read`/`user:create`/`role:read`/`role:update`/`org:read`/`cycle:read` 等（`:292-353`），但 009 迁移只种子"4 个内置角色、引导管理员"（§11）；L3-BPC-SPEC-005 要求其接口使用 `role:assign-perm`（`:357`、`:380`），并把目录种子放在自己的 011+ 迁移（`:794`）。
- **缺口**：没有任何一份规格**完整枚举**系统管理模块的模块码/菜单码/操作码清单，`role:assign-perm` 是否包含在种子中只由 L3-BPC-SPEC-005 的口头约定决定（`:951` "种子只授予评审确认的角色"）。一旦种子漏码，L3-BPC-SPEC-004 全部接口在 bootstrap 结束后会稳定 403/1008。
- **建议**：L3-BPC-SPEC-004 增加「附录 A 系统管理权限码清单」（模块/菜单/操作三级，明确包含 `role:assign-perm`），作为种子唯一来源；L3-BPC-SPEC-005 §9.1 第 3 步改为"按 L3-BPC-SPEC-004 附录 A 生成，额外补充字段与维度目录"。

### P1-2 错误码 1205 被两规格同时定义

- **证据**：L3-BPC-SPEC-005 `:646` 定义 `1205 = PERMISSION_RESOURCE_INVALID`（操作/字段/维度/值无效）；L3-BPC-SPEC-004 在组织引用（`:307`）、角色引用（`:308`）、组织负责人（`:341`）三处使用 `400/1205`。
- **影响**：同一数字承载"权限资源无效"与"用户/组织引用无效"两种语义，前端无法按码分流，错误码注册表出现双所有者。
- **建议**：L3-BPC-SPEC-004 新增 `1118 REFERENCE_INVALID`（400）并替换上述三处；1205 保留给 L3-BPC-SPEC-005 的权限资源语义。

### P2-1 角色列表「已配置维度数」的跨规格读取未声明

- **证据**：L3-BPC-SPEC-004 §6.3 要求 `GET /api/system/roles` 返回"已配置维度数"（`:314`），数据来自 L3-BPC-SPEC-005 的 `role_dimension_rules`；L3-BPC-SPEC-004 §8.2 未说明该仓储可读 L3-BPC-SPEC-005 的表。
- **建议**：在 L3-BPC-SPEC-004 §8.2 显式声明"只读聚合允许读取 L3-BPC-SPEC-005 的 `role_dimension_rules`（统计型查询，不写）"，或改为 L3-BPC-SPEC-005 提供服务方法，避免实现时自行跨规格取数。

### P2-2 阶段 3 的权限入口时序未定义

- **证据**：L3-BPC-SPEC-004 阶段 3 写"角色 CRUD（权限配置入口对接 L3-BPC-SPEC-005）"（§13），但 L3-BPC-SPEC-005 接口在其迁移 011+ 之后才存在；L3-BPC-SPEC-004 只规定了"维度数返回 null"（§6.3），未规定「权限」按钮在接口未就绪时的表现。
- **建议**：明确阶段 3 期间「权限」按钮置灰并提示"权限配置尚未启用"，避免点击后 404。

### P2-3 i18n 前缀在 L3-BPC-SPEC-005 内部不统一

- **证据**：目录种子用 `permissionCatalog.*`（`:405-406`），而基础范围说明用 `permission.baseScope.*.hint`（§4.4）。
- **建议**：统一为 `permissionCatalog.*` 一个命名空间，或在 §9.2 明确"目录 nameKey 与界面静态文案分属不同命名空间"的规则。

### P2-4 维度值分页默认 5 与项目规范偏离

- **证据**：L3-BPC-SPEC-005 §7.5 `pageSize` 枚举 5/10/20、默认 5；项目规范要求列表默认 20、上限 100。
- **建议**：注明维度值是"选择器列表"，显式豁免默认 20 的要求；或把默认值改为 10 并说明理由。

## 四、核对中已修正的事项

| 事项 | 处置 |
| --- | --- |
| L3-BPC-SPEC-004 头部关联规格仍指向 L3-BPC-SPEC-005 v1.4 | 已改为 v1.5 |

## 五、签署建议

1. **先修 P1-1、P1-2**（各 1 处集中修改，不影响其他章节）。
2. P2-1～P2-4 建议在签署前一次性写入，避免遗留到编码阶段。
3. 修订后三份规格可同批签署为"已评审"，届时 L3-BPC-SPEC-004 阶段 1（迁移 004–009 + bootstrap 鉴权）解锁；L3-BPC-SPEC-005 与 L3-BPC-SPEC-001 的编码需在 L3-BPC-SPEC-004 之后或同批推进。
4. **未验证项**：未执行任何构建、迁移或测试；本报告仅代表文档层一致性，不代表实现可用。

## 六、修订闭环（2026-12-18，L3-BPC-SPEC-004 v1.3 / L3-BPC-SPEC-005 v1.6）

| 原编号 | 处置 | 落点 |
| --- | --- | --- |
| P1-1 权限码无单一来源 | 新增「附录 A 系统管理权限码清单」：1 个模块码、6 个菜单码、24 个操作码，含 `role:assign-perm`；声明码表变更须同步 L3-BPC-SPEC-005 种子、前端 `meta.permission` 与本附录，三处不一致按 P0 | L3-BPC-SPEC-004 附录 A；L3-BPC-SPEC-005 §9.1 |
| P1-2 1205 双语义 | L3-BPC-SPEC-004 新增 `1118 REFERENCE_INVALID`，组织/角色/负责人三处改用它；1205 归还 L3-BPC-SPEC-005 的权限资源语义 | L3-BPC-SPEC-004 §7.2、§6.2、§6.4 |
| P2-1 跨规格读取未声明 | 声明唯一允许的只读聚合：`role.repository` 可 `COUNT(DISTINCT dimension_id)` 读 L3-BPC-SPEC-005 的 `role_dimension_rules`，带 `tenant_id`，禁止新增写方法 | L3-BPC-SPEC-004 §8.2 |
| P2-2 阶段 3 入口时序 | 「权限」按钮灰置并提示「权限配置尚未启用」，禁止直接跳转或 404 | L3-BPC-SPEC-004 §13 |
| P2-3 i18n 前缀不统一 | 统一为 `permissionCatalog.baseScope.*.hint` | L3-BPC-SPEC-005 §4.4 |
| P2-4 pageSize 默认 5 | 注明维度值为选择器列表，显式豁免「默认 20」，上限仍为 20 | L3-BPC-SPEC-005 §7.5 |

### 6.1 版本与引用同步

| 文件 | 版本 | 引用 |
| --- | --- | --- |
| L3-BPC-SPEC-001 | v1.15 | 承接 L3-BPC-SPEC-004 v1.3 §7.3 |
| L3-BPC-SPEC-004 | v1.3 | 关联 L3-BPC-SPEC-001 v1.15、L3-BPC-SPEC-005 v1.6 |
| L3-BPC-SPEC-005 | v1.7 | 前置 L3-BPC-SPEC-001 v1.15、L3-BPC-SPEC-004 v1.3 |

### 6.2 复核结论

- L3-BPC-REVIEW-006 的 2 项 P1 与 4 项 P2 全部闭环，三份规格在文档层无未决冲突。
- 三份规格均为「草稿（待评审）」，等待签署；签署后方可解锁 L3-BPC-SPEC-004 阶段 1 编码。
- 附录 A 的 24 个操作码与原型实际菜单仍需在种子迁移时逐项核对，已固化为 L3-BPC-SPEC-005 §14.1 的 T-21 断言（1/6/24 集合一致、`role:assign-perm` 唯一），比对失败即种子迁移不通过。
