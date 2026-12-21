# L3-BPC-REVIEW-007 找回密码实现评审

## 一、元信息

| 项目 | 内容 |
| --- | --- |
| 评审编号 | L3-BPC-REVIEW-007 |
| 对象 | L3-BPC-SPEC-002 找回密码 v1.0（已通过）及对应后端/前端实现 |
| 范围 | 迁移 016、`password-reset-token` 仓储、`mailer` 客户端、`password-reset` 服务/控制器/路由、冷却中间件、环境变量、前端两个页面与入口 |
| 依据 | L3-BPC-SPEC-002 §3–§11、`project_rules.md`、`backend.md`、`database.md`、`frontend.md`、`security.md`、`code_naming.md` |
| 方式 | 静态分层核查 + 实际执行（后端单测、MySQL 集成测试、前端单测、`vue-tsc` 类型检查、生产构建） |
| 日期 | 2026-12-20 |
| 结论 | **通过**：无 P0、无未闭环 P1；P2 事项记录在 §五，不阻断交付 |

## 二、实施清单

### 2.1 后端

| 文件 | 变更 |
| --- | --- |
| `server/migrations/016_create_password_reset_tokens.sql` / `.down.sql` | 新建一次性令牌表（含 `uk_..._token_hash` 唯一索引、`idx_..._user_id(user_id, created_at)`、外键 `ON DELETE CASCADE`），`.down.sql` 仅 `DROP TABLE` |
| `server/src/repositories/password-reset-token.repository.js` | `create` / `findByHash` / `consume` / `invalidateByUserId` / `deleteExpired`；返回对象不含 `tokenHash` |
| `server/src/repositories/user.repository.js` | 新增 `resetPassword({ id, passwordHash })`：按主键更新密码并 `token_version = token_version + 1` |
| `server/src/repositories/refresh-token.repository.js` | 新增 `deleteAllByUserId(userId)`：物理删除会话（D-3） |
| `server/src/utils/token.js` | 新增 `generatePasswordResetToken`（32 字节 base64url）、`hashPasswordResetToken`（SHA-256 hex） |
| `server/src/clients/mailer/{index,mock,smtp,template}.js` | `createMailer` 按 `MAIL_PROVIDER` 装配；`mock` 追加 JSONL 到 `MAIL_MOCK_DIR`（不写日志）；`smtp` 走 nodemailer，10 秒超时；正文含链接、有效期与一次性说明 |
| `server/src/services/password-reset.service.js` | `requestReset` / `verifyToken` / `resetPassword`；冷却与统一响应口径、条件更新裁决、重置后清会话、成功/失败审计 |
| `server/src/controllers/password-reset.controller.js` | 三个处理器，统一 `Cache-Control: no-store`，重置成功复用 `clearRefreshCookie` |
| `server/src/middlewares/reset-cooldown.js` | 邮箱摘要维度的进程内冷却，命中直接返回统一成功体 |
| `server/src/schemas/auth.schema.js` | 抽出共享密码字段；新增 `forgotPasswordSchema`、`verifyResetTokenSchema`、`resetPasswordSchema` |
| `server/src/routes/auth.routes.js` | 三条新路由，限流与校验顺序：限流 → 校验 → 冷却 |
| `server/src/config/env.js` | 新增限流/令牌/冷却/邮件 12 项配置；生产环境强制 `MAIL_PROVIDER=smtp`、`SMTP_*` 必填、`FRONTEND_BASE_URL` 必填且 https |
| `server/src/utils/errors.js` | 新增 `RESET_TOKEN_INVALID: 1020` 与 `401` 映射 |
| `server/src/models/role-permission.constants.js` | `AUDIT_MODULE.PASSWORD = 'auth.password'` |
| `server/src/container.js`、`server/src/server.js` | 装配 `mailer` 与 `passwordResetService`；清理任务同时清理过期重置令牌，两段各自 try/catch |

### 2.2 前端

| 文件 | 变更 |
| --- | --- |
| `client/src/api/http.ts` | 新增 `silent` 请求选项：为 true 时拦截器只 reject，不弹全局提示 |
| `client/src/api/auth.ts` | `requestPasswordReset` / `verifyResetToken`（silent）/ `resetPassword` |
| `client/src/views/ForgotPasswordView.vue` | 邮箱申请、统一成功文案、60 秒倒计时、返回登录 |
| `client/src/views/ResetPasswordView.vue` | 四态（`checking`/`invalid`/`valid`/`success`）、密码与确认密码校验（含 72 字节上限）、成功后清空令牌并 `replace` 到登录页 |
| `client/src/router/index.ts` | 新增 `/forgot-password`、`/reset-password`（`guestOnly`） |
| `client/src/views/LoginView.vue` | 密码项下方新增「忘记密码？」入口 |
| `client/index.html` | `<meta name="referrer" content="no-referrer">` |

### 2.3 文档同步

| 文档 | 变更 |
| --- | --- |
| `docs/specs/L3-BPC-SPEC-002-找回密码.md` | 状态改为已通过；变更记录追加评审通过行 |
| `docs/specs/L3-BPC-SPEC-001-用户注册.md` | 错误码表追加 `1020`（L3-BPC-SPEC-002 新增） |
| `docs/specs/L3-BPC-SPEC-004-系统管理.md` | 审计 `module` 枚举追加 `auth.password` |

## 三、规格对照

| 规格条目 | 实现位置 | 结论 |
| --- | --- | --- |
| D-1 一次性链接令牌、DB 只存摘要 | `utils/token.js`、迁移 016 `token_hash CHAR(64)` | 符合 |
| D-2 条件更新在事务内裁决 | `password-reset-token.repository.js#consume` + `service.resetPassword` | 符合 |
| D-3 物理删除 refresh token + `token_version + 1` | `refresh-token.repository.js#deleteAllByUserId`、`user.repository.js#resetPassword` | 符合 |
| D-4 提交后异步投递、失败不影响结果 | `service.deliver`（`void` 调用 + try/catch 记 error） | 符合 |
| D-5 mock 落文件、不写日志 | `clients/mailer/mock.js`（无 logger 依赖） | 符合 |
| D-6 邮箱摘要冷却、与账号存在性无关 | `middlewares/reset-cooldown.js` | 符合 |
| D-7 禁用账号不发信但返回统一成功 | `service.requestReset` 分支 + `account-disabled` 审计 | 符合 |
| D-8 沿用三条既有路径 | `routes/auth.routes.js` | 符合（`code_naming.md` §三.4 例外） |
| §3.1 表结构、索引、无 `tenant_id` | 迁移 016 | 符合 |
| §4.1 `cache-control: no-store`、错误码 1020 | 控制器 `sendNoStore`、`errors.js` | 符合 |
| §4.2 限流 + 冷却 + 统一响应 | 路由 + 中间件 + 控制器 | 符合 |
| §4.3 POST 校验、200 + `valid` | 控制器 `verify` | 符合 |
| §4.4 事务顺序、`Set-Cookie` 清除 | `service.resetPassword`、`controller.reset` | 符合 |
| §6 配置项全部进 zod、启动校验 | `config/env.js` | 符合 |
| §7 清理任务复用既有节拍 | `server.js#purgeExpiredTokens` | 符合 |
| §8 审计：成功同事务、失败独立事务 | `service` 内 `append` / `appendIndependent` | 符合 |
| §9 分层落点 | routes→controllers→services→repositories，邮件走 clients | 符合 |
| §10.1 登录页入口 | `LoginView.vue` | 符合 |
| §10.2 referrer 策略 | `index.html` | 符合 |

## 四、验证结果

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 后端单元测试 | `npm test`（server） | 93 项全部通过（含新增 `password-reset.service`、`reset-cooldown`、`mailer`、schema、token、env 用例） |
| MySQL 集成测试 | `npm run test:db`（server） | 29 项全部通过，其中找回密码 11 项（I-1 ~ I-11） |
| 前端单元测试 | `npx vitest run`（client） | 见 §4.1 |
| 前端类型检查 | `npx vue-tsc --noEmit` | 无错误 |
| 前端生产构建 | `npm run build`（client） | 见 §4.1 |
| 迁移回滚演练 | 管理员账号执行 `016...down.sql` → `up.sql` | 表被删除后重建，`users` 数据不受影响 |

### 4.1 前端执行说明

本机为 WSL2 跨 `/mnt/c` 运行，`vitest.config` 将 `element-plus` 内联，`DashboardView.vue` 单文件导入实测耗时约 193 秒，超出默认 5 秒用例超时。因此按文件分组执行：

| 文件 | 覆盖 | 结果 |
| --- | --- | --- |
| `tests/password-reset-http.spec.ts` | F-1（路径/方法/载荷、`silent` 开关） | 3 项通过 |
| `tests/password-reset-view.spec.ts` | F-2 ~ F-6 | 12 项通过 |
| `tests/router-guard.spec.ts` | F-7（两个公开路由）+ 既有守卫用例 | 3 项通过（2026-12-21 修复 P2-2 后整文件通过） |
| 既有认证相关用例：`auth-http`、`auth-lock`、`login-view`、`register-view`、`form-validation`、`i18n-locales` | 回归 | 28 项通过，无回归 |
| 生产构建 `npm run build` | 产物含 `ForgotPasswordView`、`ResetPasswordView` 独立 chunk | 成功（56.46s） |

合计 44 项前端用例通过；`auth-store.spec.ts` 的既有失效断言已于 2026-12-21 修复（见 P2-1）。

## 五、发现项

### P2-1 既有 `auth-store.spec.ts` 的 T-27 断言与当前实现不一致（已闭环）

- **现象**：`T-27 恢复成功` 断言 `auth.user?.email` 等于会话邮箱，但 `stores/auth.ts#applySession` 明确将 `user` 置空（`:20-26`），由 `loadProfile` 统一拉取资料与权限，`bootstrap` 不调用 `loadProfile`。该断言自实现调整后即不可能通过，与本次改动无关。
- **证据**：`client/tests/auth-store.spec.ts:41`、`client/src/stores/auth.ts:20-26`、`:37-45`。
- **处置（2026-12-21）**：断言与实现对齐，用例改为「`bootstrap` 只写入内存令牌、`user` 仍为 `null`、不写任何 storage」，并新增一条用例断言「恢复后调用 `loadProfile` 才填充资料且只请求一次 `fetchMe`」。文件 4 项全部通过。

### P2-2 既有 `router-guard.spec.ts` 的「已登录访问 /dashboard」用例在本机超时（已闭环）

- **现象**：该用例设置访问令牌后导航到 `/dashboard`，会加载 `DashboardView.vue`；本机该单文件导入实测约 193 秒，默认 5 秒超时必然失败，与本次改动无关（本次只新增两个 `guestOnly` 路由，F-7 用例单独执行通过）。
- **证据**：临时探针测量（文件已删除）显示 `import('@/views/DashboardView.vue')` ≈ 193s；`vitest.config` 将 `element-plus` 内联放大了转换成本。
- **补充证据**：放行受保护路由后守卫会调用 `auth.loadProfile()`，未打桩时 `fetchMe` 会发起真实请求并在 jsdom 中失败，进而被重定向到 `/login`，断言本身也不成立。
- **处置（2026-12-21）**：该文件职责是断言导航结果，故用桩隔离页面组件（`DashboardLayout`、`DashboardView`、`LoginView`、`ForgotPasswordView`、`ResetPasswordView`）与 `@/api/http`、`@/api/auth`，不再编译真实 SFC、不再发起真实请求。整文件 3 项通过，用例耗时 47ms（修复前单用例 > 193s 且必失败）。

### P2-3 `mock` 邮件记录比规格多一个 `from` 字段

- **证据**：`clients/mailer/mock.js` 写入 `{ from, to, resetUrl, expiresAt, createdAt }`；L3-BPC-SPEC-002 §5.2 列举的是 `{ to, resetUrl, expiresAt, createdAt }`。
- **判定**：属于字段超集，仅影响开发期排障文件，不进入接口与审计，无需修改。

### P2-4 `createMailer` 未接收 `logger`

- **证据**：L3-BPC-SPEC-002 §5.1 的工厂签名含 `logger`；实现中 `mock` 与 `smtp` 均不使用 logger（D-5 要求 mock 不写日志，smtp 失败由服务层记录），为避免无用参数未透传。
- **判定**：行为与规格一致，仅签名少一个未使用参数。

### P2-5 `I-11` 用例改为静态校验

- **说明**：应用账号按 `database.md` 不授予 DDL，集成测试无法直接执行 `DROP TABLE`；已用管理员账号实际演练回滚与重建（§四），用例保留脚本成对性与「回滚只删本表」的静态断言。

## 六、结论

实现与 L3-BPC-SPEC-002 v1.0 的决策、契约、分层与安全约束一致；后端 93 项单测、11 项找回密码集成测试、44 项前端用例、`vue-tsc` 类型检查与生产构建均通过（整套 `test:db` 29 项通过）。未发现 P0，无未闭环 P1；§五 的 5 项 P2 不阻断交付，其中 P2-1、P2-2 已于 2026-12-21 修复并闭环，P2-3 ~ P2-5 为已知实现取舍，无需修改。
