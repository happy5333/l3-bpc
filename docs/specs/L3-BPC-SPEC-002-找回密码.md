# L3-BPC-SPEC-002 找回密码

- 关联需求：L3-BPC-REQ-002 找回密码（v1.0，2026-12-14）
- 状态：**已通过（v1.0，2026-12-20 评审通过，进入实施）**
- 适用分层：后端 `routes → controllers → services → repositories`（外部邮件投递走 `clients`），前端 `views → api`
- 上游依赖：L3-BPC-SPEC-001（`users`、`refresh_tokens`、错误码、日志脱敏、Origin 校验、令牌工具）、L3-BPC-SPEC-004（`users.status`、`tenant_id`、审计表）

## 一、范围与目标

### 1.1 目标

为已注册用户提供自助找回密码：提交邮箱 → 收一次性重置链接 → 设置新密码 → 全部旧会话失效。

### 1.2 本期实施（P0）

1. 新表 `password_reset_tokens`（迁移 016）与仓储层。
2. 三个接口：申请重置、校验重置链接、提交新密码。
3. `mailer` 抽象层：`mock`（开发，落文件）与 `smtp`（生产）两种实现，由环境变量切换。
4. 前端两个页面：`/forgot-password`、`/reset-password`，并在登录页加入口。
5. 重置令牌的定时清理，复用现有 refresh token 清理节拍。
6. 重置成功后的会话吊销（物理删除 refresh token + `token_version` 自增）。

### 1.3 不在本期实施

- 邮箱验证 / 注册激活、已登录用户「修改密码」（校验旧密码）、短信与第三方找回。
- 邮件模板国际化、品牌化、退订、投递重试队列与告警（仅记日志）。
- Redis / 共享存储限流：与现有 IP 限流口径一致，多实例各自独立计数。
- 前端对 `/reset-password` 的 HTML 级 `Cache-Control`：本期由 `<meta name="referrer">` + 接口 `no-store` 覆盖，HTML 缓存策略列入部署清单（见 §10.4）。

### 1.4 与既有规格的关系

| 规格 | 关系 |
| --- | --- |
| L3-BPC-SPEC-001 | 复用 `users`、`refresh_tokens`、`{ code, message, data }` 响应结构、`error-handler` 状态码映射、`origin-check`、`logger` 脱敏、`utils/token.js`。**修订点**：错误码表追加 `1020`，前端登录页新增「忘记密码」入口（见 §12） |
| L3-BPC-SPEC-004 | 只读消费 `users.status`、`users.tenant_id`；审计写入 `audit_logs`，模块名新增 `auth.password`，`module` 列为 `VARCHAR(64)`，**无需新增迁移** |
| L3-BPC-SPEC-005 | 无交集（重置流程不含角色与权限判定） |

## 二、关键设计决策

| 编号 | 决策 | 理由与取舍 |
| --- | --- | --- |
| D-1 | 凭据为**一次性链接令牌**（32 字节随机、base64url），DB 只存 SHA-256 十六进制摘要 | 与 refresh token 同口径；DB 泄露无法还原凭据；链接天然适配邮件客户端 |
| D-2 | 令牌校验与消费用**条件更新**在事务内完成 | 满足 NFR-7：`UPDATE ... WHERE used_at IS NULL AND expires_at > UTC_TIMESTAMP()` 的 `affectedRows` 是唯一胜负裁决，不依赖「先查后改」 |
| D-3 | 重置成功后**物理删除**该用户全部 `refresh_tokens` 行，并 `token_version + 1` | 若仅置 `revoked_at`，旧令牌下次刷新会命中 reuse 检测并触发 `revokeAllByUserId`，可能连带吊销用户重新登录后的新会话；物理删除与 L3-BPC-SPEC-001 登出语义一致，同时 `token_version` 自增让在途 access token 立即失效 |
| D-4 | 邮件在事务提交后**异步投递、不阻塞响应** | NFR-1 要求两条分支（邮箱存在 / 不存在）响应时间不可区分；同时 NFR-8 要求发送失败不影响对外结果 |
| D-5 | `mock` 通道把邮件写入**本地文件**，不写日志 | L3-BPC-REQ-002 验收 5 允许「日志或本地文件」，而 NFR-2 禁止重置链接出现在任何日志字段中；两者冲突时以更严格的 NFR-2 为准，验收 5 由文件满足 |
| D-6 | 同一邮箱 60 秒冷却用**进程内 Map**，键为邮箱 SHA-256，与账号是否存在无关 | 与现有 `login-throttle` 同口径；键做摘要，避免内存中留明文邮箱；不引入共享存储 |
| D-7 | 禁用账号（`status='disabled'`）**允许完成重置**，但申请阶段不发信 | 登录时已有 `1010` 拦截，重置不构成绕过；申请阶段不发信可减少对禁用账号的打扰。副作用与「存在即发信」不同，但对外响应完全一致，不构成枚举信标（见待确认 C-1） |
| D-8 | 三个接口沿用 L3-BPC-REQ-002 给定的路径（`/password/forgot`、`/password/verify`、`/password/reset`） | 上游需求已固定契约；属 `code_naming.md` §三.4 允许的「动作子路径」例外，与既有 `password-reset`、`set-current` 同类，提交说明中登记理由 |

## 三、数据模型

### 3.1 表 `password_reset_tokens`（迁移 016）

| 字段 | 类型 | 约束 | 说明 |
| --- | --- | --- | --- |
| id | BIGINT UNSIGNED | PK, AUTO_INCREMENT | 主键 |
| user_id | BIGINT UNSIGNED | NOT NULL, FK → `users.id` ON DELETE CASCADE | 所属用户 |
| token_hash | CHAR(64) | NOT NULL, UNIQUE | 令牌 SHA-256 十六进制摘要，不存明文 |
| expires_at | DATETIME | NOT NULL | 过期时间（UTC，写入时 `DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE)`） |
| used_at | DATETIME | NULL | 使用时间；NULL 表示未使用 |
| requested_ip | VARCHAR(45) | NOT NULL DEFAULT '' | 申请来源 IP，仅用于排障与滥用分析 |
| created_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | 创建时间 |
| updated_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | 更新时间 |

- 唯一索引：`uk_password_reset_tokens_token_hash (token_hash)`
- 普通索引：`idx_password_reset_tokens_user_id (user_id, created_at)`（失效旧令牌、查最新一条）
- 字符集：`utf8mb4` / `utf8mb4_general_ci`
- **不设 `tenant_id`**：可由 `users.tenant_id` 推导，避免同字段双写（见项目记忆中 L3-BPC-SPEC-004/005 的字段归属教训）
- 迁移脚本：`server/migrations/016_create_password_reset_tokens.sql` / `016_create_password_reset_tokens.down.sql`（`.down.sql` 执行 `DROP TABLE`）

### 3.2 复用的表

- `users`：读 `id`、`tenant_id`、`email`、`status`；写 `password_hash`、`token_version`。
- `refresh_tokens`：重置成功时按 `user_id` 物理删除。

### 3.3 领域对象

```text
PasswordResetToken {
  id: number,
  userId: number,
  expiresAt: string,   // UTC
  usedAt: string | null,
  createdAt: string
}
// 仓储返回对象中不含 tokenHash（仅作为查询入参出现）

ResetRequestResult { accepted: true }          // 固定结构，两个分支完全一致
ResetVerifyResult  { valid: boolean, expiresAt?: string }
```

## 四、接口契约

### 4.1 通用约定

- 前缀 `/api/auth`，全部经过全局 `/api` 限流、`createOriginCheck`（跨站写请求 `403 / 1008`）。
- 响应结构统一 `{ code, message, data }`；错误经 `error-handler` 映射，不暴露堆栈与 SQL。
- 三个接口响应头均设置 `Cache-Control: no-store`。
- 新增错误码：

| HTTP | code | 标识 | message | 场景 |
| --- | --- | --- | --- | --- |
| 401 | 1020 | `RESET_TOKEN_INVALID` | 重置链接无效或已过期，请重新申请 | 令牌不存在、已使用、已过期、格式非法 |

- `1020` 是**唯一**的令牌失败码：不区分「不存在 / 已用 / 过期 / 被新令牌顶替」，避免任何枚举与状态推断。
- 入参校验失败仍为 `400 / 1001`；限流为 `429 / 1003`。

### 4.2 申请重置 `POST /api/auth/password/forgot`

- 限流：单 IP `PASSWORD_FORGOT_RATE_LIMIT_MAX`（默认 5）次 / `PASSWORD_FORGOT_WINDOW_MINUTES`（默认 60）分钟，命中返回 `429 / 1003`。
- 邮箱冷却：同一邮箱 `PASSWORD_RESET_EMAIL_COOLDOWN_SECONDS`（默认 60）秒内重复申请，**直接返回统一成功结果**，不查库、不发信、不写审计。

请求体：

```json
{ "email": "user@example.com" }
```

校验（zod）：`email` 必填、trim、转小写、email 格式、max 320；`strict()`。

统一成功响应 `200`（**两个分支逐字节一致**）：

```json
{ "code": 0, "message": "ok", "data": { "accepted": true } }
```

处理流程：

1. 冷却命中 → 返回统一成功。
2. 查 `users`（`findAuthAccountByEmail`）。**未命中** → 返回统一成功，不写库、不发信、不写审计。
3. 命中且 `status='enabled'`：
   - 事务内：`UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL`（作废旧令牌，满足 FR-5）→ `INSERT` 新令牌（`expires_at = UTC_TIMESTAMP() + TTL`）。
   - 提交后异步投递邮件（D-4），失败仅 `logger.error({ err, userId })`，**不记录链接与令牌**。
   - 写成功审计（独立事务，见 §8）。
4. 命中但 `status='disabled'`：不作废旧令牌、不写新令牌、不发信，仍返回统一成功（D-7），写 failure 审计（`reason: 'account-disabled'`）。

### 4.3 校验重置链接 `POST /api/auth/password/verify`

- 限流：单 IP `PASSWORD_RESET_RATE_LIMIT_MAX`（默认 10）次 / `PASSWORD_RESET_WINDOW_MINUTES`（默认 15）分钟。
- 选择 `POST` 而非 `GET`：令牌放请求体，避免出现在访问日志、代理日志与浏览器历史之外的任何 URL 位置。

请求体：

```json
{ "token": "<opaque>" }
```

校验（zod）：`token` 必填、`string`、min 1、max 128；**不校验长度与字符集**，格式非法的令牌统一落到「查不到」而返回 `valid:false`，避免与 `1001` 产生可区分的响应差异。

响应 `200`：

```json
{ "code": 0, "message": "ok", "data": { "valid": true, "expiresAt": "2026-12-20T10:30:00.000Z" } }
```

- 不可用时 `data` 为 `{ "valid": false }`，HTTP 仍为 `200`：该接口是页面初始化的状态查询，用 200 让前端做内联渲染，不触发全局错误提示（见 §9.2 的 `silent`）。
- 本接口只读，不消费令牌、不写审计、不修改 `used_at`。

### 4.4 提交新密码 `POST /api/auth/password/reset`

- 限流：同 4.3（`PASSWORD_RESET_RATE_LIMIT_MAX` / 15 分钟），命中 `429 / 1003`。

请求体：

```json
{ "token": "<opaque>", "password": "newpass123" }
```

校验（zod）：

- `token`：同 4.3。
- `password`：8–64 位、必须同时含字母与数字、UTF-8 ≤ 72 字节、拒绝首尾空白静默截断 —— 与注册 `registerSchema` 的 `password` 完全一致，复用同一规则构造器，避免两处规则漂移。

成功响应 `200`：

```json
{ "code": 0, "message": "ok", "data": { "reset": true } }
```

同时 `Set-Cookie: bpc_refresh_token=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Strict`（复用 `clearRefreshCookie`），确保浏览器不再保留旧会话 Cookie。

失败响应：

| HTTP | code | 场景 |
| --- | --- | --- |
| 401 | 1020 | 令牌无效 / 过期 / 已使用 |
| 400 | 1001 | 密码不合规（含 72 字节上限） |
| 429 | 1003 | 触发限流 |
| 403 | 1008 | 跨站 `Origin` |

事务与并发（NFR-7）：

```text
BEGIN
  affected = UPDATE password_reset_tokens
                SET used_at = UTC_TIMESTAMP()
              WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()
  if affected <> 1 -> ROLLBACK, 抛 DomainError(1020)
  DELETE FROM refresh_tokens WHERE user_id = ?            -- D-3
  affectedUser = UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?
  if affectedUser <> 1 -> ROLLBACK, 抛 DomainError(1020)
  审计（同一事务写入，失败随事务回滚）
COMMIT
```

- 同一令牌并发 N 次提交，仅一次 `affected = 1`，其余全部 `1020`。
- 不校验 `users.status`、不校验「新密码是否等于旧密码」（A-6）。
- 事务提交后异步投递「密码已重置」通知邮件？**本期不发**（不在 L3-BPC-REQ-002 范围），仅在审计留痕。

### 4.5 幂等与并发小结

| 场景 | 结果 |
| --- | --- |
| 同一邮箱并发申请两次 | 冷却中间件在进入服务前裁决，只有一次写库；未命中的那次返回统一成功 |
| 同一令牌并发重置两次 | 仅一次成功，另一次 `1020` |
| 重置与登录并发 | 重置事务提交后 `token_version` 自增，重置前签发的 access token 立即失效；IP 新登录不受影响 |

## 五、邮件投递

### 5.1 抽象

`server/src/clients/mailer/index.js` 导出 `createMailer({ provider, logger, from, mockDir, smtp })`，统一接口：

```text
sendPasswordReset({ to, resetUrl, expiresAt }) -> Promise<{ delivered: boolean, channel: 'mock'|'smtp' }>
```

业务层（`password-reset.service.js`）只依赖该接口，不感知实现；provider 由 `MAIL_PROVIDER` 决定。

### 5.2 `mock` 实现（开发默认）

- 追加一行 JSON 到 `${MAIL_MOCK_DIR}/password-reset.jsonl`：`{ to, resetUrl, expiresAt, createdAt }`。
- 目录不存在时递归创建；写入失败向调用方 reject，由调用方 `logger.error` 记录。
- **不输出到日志**（D-5）。
- 该目录加入 `.gitignore`：`server/var/`。

### 5.3 `smtp` 实现（生产）

- 依赖 `nodemailer`（新增到 `server/package.json` 的 `dependencies`，版本由 `npm install` 落锁，不手工编辑 lockfile）。
- 连接参数：`SMTP_HOST`、`SMTP_PORT`（默认 587）、`SMTP_SECURE`（`true`/`false`）、`SMTP_USER`、`SMTP_PASSWORD`、`MAIL_FROM`。
- 纯文本 + HTML 双版本；正文包含：一次性说明、有效期、重置链接、「非本人操作请忽略」提示。
- 发送超时 10 秒，失败向调用方 reject（由调用方记录 error 日志）。

### 5.4 邮件内容

- 重置链接：`${FRONTEND_BASE_URL}/reset-password?token=<明文令牌>`（A-7）。
- 链接与令牌只出现在邮件正文与 mock 文件中，**不得**进入日志、审计、响应体。

## 六、配置项

`server/src/config/env.js` 新增（全部进 zod schema，启动即校验）：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PASSWORD_FORGOT_RATE_LIMIT_MAX` | 5 | 申请接口单 IP 窗口内最大次数 |
| `PASSWORD_FORGOT_WINDOW_MINUTES` | 60 | 申请接口限流窗口（分钟） |
| `PASSWORD_RESET_RATE_LIMIT_MAX` | 10 | 校验与重置接口单 IP 窗口内最大次数 |
| `PASSWORD_RESET_WINDOW_MINUTES` | 15 | 校验与重置接口限流窗口（分钟） |
| `PASSWORD_RESET_TOKEN_TTL_MINUTES` | 30 | 重置令牌有效期（分钟） |
| `PASSWORD_RESET_EMAIL_COOLDOWN_SECONDS` | 60 | 同一邮箱重复申请冷却（秒） |
| `FRONTEND_BASE_URL` | `http://localhost:5173` | 重置链接前端基址，末尾斜杠自动归一化 |
| `MAIL_PROVIDER` | `mock` | `mock` \| `smtp` |
| `MAIL_MOCK_DIR` | `./var/mail-outbox` | mock 投递目录（相对进程工作目录） |
| `MAIL_FROM` | `no-reply@bpc.local` | 发件人 |
| `SMTP_HOST` | 空 | `MAIL_PROVIDER=smtp` 时必填 |
| `SMTP_PORT` | 587 | `1–65535` |
| `SMTP_SECURE` | `false` | `true` 时走 465 隐式 TLS |
| `SMTP_USER` / `SMTP_PASSWORD` | 空 | `MAIL_PROVIDER=smtp` 时必填 |

生产环境（`NODE_ENV=production`）在 `superRefine` 中追加硬性校验，任一不满足即启动失败：

1. `MAIL_PROVIDER` 必须为 `smtp`（禁止生产环境静默使用 mock）。
2. `SMTP_HOST`、`SMTP_USER`、`SMTP_PASSWORD` 非空。
3. `FRONTEND_BASE_URL` 必须显式配置且为 `https://`（带令牌的链接不允许明文传输）。

`.env.example` 同步追加上述变量与注释，不写真实值。

## 七、清理与运维

- `server/src/server.js` 的 `purgeExpiredTokens` 增加一次 `passwordResetTokenRepository.deleteExpired()`，与 refresh token 清理同一次节拍（`TOKEN_CLEANUP_INTERVAL_MINUTES`）；两段各自 `try/catch`，互不影响。
- 清理条件：`expires_at <= UTC_TIMESTAMP()`。已使用记录随过期一并删除，因此不需要额外的保留期配置，也不会破坏「已使用 → 1020」的语义（该语义不依赖记录是否存在）。
- 启动时执行一次，随后按间隔执行；日志记录 `deleted` 计数，不记录任何令牌内容。

## 八、审计

- `server/src/models/role-permission.constants.js` 的 `AUDIT_MODULE` 新增 `PASSWORD: 'auth.password'`。
- 事件：

| 场景 | module | action | result | 写入方式 | 关键字段 |
| --- | --- | --- | --- | --- | --- |
| 申请成功（已发信） | `auth.password` | `auth.password.request` | success | 独立事务 | `targetType='user'`、`targetId=userId`、`after={expiresAt}` |
| 申请命中禁用账号 | `auth.password` | `auth.password.request` | failure | 独立事务 | `after={reason:'account-disabled'}` |
| 重置成功 | `auth.password` | `auth.password.reset` | success | 与业务同事务 | `targetType='user'`、`targetId=userId` |
| 重置失败（令牌无效） | `auth.password` | `auth.password.reset` | failure | 独立事务 | `actorUserId=null`、`after={reason:'invalid-token'}`、`tenantId` 取 1（与登录失败一致） |

- `before_json` / `after_json` / `diff_json` 中**禁止**出现令牌、令牌摘要、邮件链接与密码（含哈希）；密码变更只记 `{ passwordChanged: true }`。
- 邮箱不存在时不写审计（与「静默跳过」一致，避免为枚举制造额外写入）。

## 九、分层落点

### 9.1 后端（`server/`）

| 文件 | 动作 |
| --- | --- |
| `migrations/016_create_password_reset_tokens.sql` / `.down.sql` | 新增表与回滚 |
| `src/repositories/password-reset-token.repository.js` | 新增：`create`、`findByHash`、`consume`、`invalidateByUserId`、`deleteExpired` |
| `src/repositories/user.repository.js` | 新增 `resetPassword({ id, passwordHash }, connection)`：更新 `password_hash` 并 `token_version = token_version + 1` |
| `src/repositories/refresh-token.repository.js` | 新增 `deleteAllByUserId(userId, connection)`（物理删除） |
| `src/clients/mailer/index.js`、`mock.js`、`smtp.js`、`template.js` | 新增邮件抽象与两种实现 |
| `src/services/password-reset.service.js` | 新增：`requestReset`、`verifyToken`、`resetPassword` |
| `src/controllers/password-reset.controller.js` | 新增：三个 handler，只做参数提取、Cookie 清理与响应封装 |
| `src/schemas/auth.schema.js` | 新增 `forgotPasswordSchema`、`verifyResetTokenSchema`、`resetPasswordSchema`；抽出与注册共用的密码规则 |
| `src/middlewares/reset-cooldown.js` | 新增：按邮箱摘要做 60 秒冷却 |
| `src/routes/auth.routes.js` | 新增 3 条路由，顺序：限流 → 校验 → （冷却）→ controller |
| `src/config/env.js` | 新增 §6 变量与生产校验 |
| `src/utils/errors.js` | 新增 `RESET_TOKEN_INVALID: 1020` 及 `DOMAIN_ERROR_STATUS` 映射（401） |
| `src/utils/token.js` | 新增 `generatePasswordResetToken`、`hashPasswordResetToken` |
| `src/models/role-permission.constants.js` | 新增 `AUDIT_MODULE.PASSWORD` |
| `src/container.js` | 装配 mailer、仓储与服务 |
| `src/server.js` | 清理任务追加重置令牌 |
| `.env.example` | 追加 §6 变量说明 |
| `.gitignore` | 追加 `server/var/` |

依赖方向：`routes → controllers → services → repositories`；`services` 只依赖 mailer 接口，禁止直接 `import nodemailer`。

### 9.2 前端（`client/`）

| 文件 | 动作 |
| --- | --- |
| `src/api/auth.ts` | 新增 `requestPasswordReset(email)`、`verifyResetToken(token)`、`resetPassword(payload)` |
| `src/api/http.ts` | 新增可选 `silent` 配置：为 `true` 时拦截器只 reject、不弹 `ElMessage.error`（供 `/password/verify` 使用） |
| `src/views/ForgotPasswordView.vue` | 新增：邮箱表单 → 统一成功文案「如果该邮箱已注册，我们已发送重置邮件」+「返回登录」；提交成功后按钮进入 60 秒倒计时（与后端冷却对齐） |
| `src/views/ResetPasswordView.vue` | 新增：`checking / invalid / valid / success` 四态；`invalid` 只展示失效提示与「重新申请」，**不渲染表单** |
| `src/router/index.ts` | 新增 `/forgot-password`、`/reset-password`，`meta.guestOnly = true` |
| `src/views/LoginView.vue` | 密码输入项下方追加「忘记密码？」链接 |
| `index.html` | 追加 `<meta name="referrer" content="no-referrer" />` |

重置页行为（对应 NFR-9）：

1. 令牌只从 `route.query.token` 读取，**不写** `localStorage` / `sessionStorage` / Pinia 持久化。
2. 无 `token` 参数 → 直接进入 `invalid` 态，不发请求。
3. 校验通过后展示「新密码 / 确认新密码」，前端规则复用 `utils/form-validation.ts#validatePassword` 并补充 UTF-8 ≤ 72 字节校验。
4. 提交成功 → 清空表单与令牌变量 → `router.replace({ name: 'login' })`（地址栏中的 `?token=` 同时被清除）。
5. 令牌失败（`1020`）→ 切换到 `invalid` 态，不用全局 toast。

## 十、安全要点

1. **不可枚举**：申请接口两条分支状态码、`code`、`message`、响应体逐字节一致；邮件异步投递消除发送耗时的分支差异；禁用账号与不存在账号均不发信。
2. **令牌强度**：32 字节 CSPRNG，base64url 编码 43 字符；DB 仅存 SHA-256 摘要；唯一索引防撞。
3. **一次性与时效**：`used_at` 条件更新保证「仅一次成功」；默认 30 分钟过期；新申请作废旧令牌。
4. **会话吊销**：物理删除 refresh token + `token_version` 自增，旧 access token 立即失效（L3-BPC-SPEC-001 v1.17 机制复用）。
5. **日志脱敏**：`logger` 现有 `redact` 覆盖 `password`、`token`、`refreshToken` 等键；新增代码禁止把 `resetUrl` 传入日志上下文，`err` 透传前剥离 `err.config`。
6. **CSRF**：`/api/auth` 的 `origin-check` 已覆盖三个新写接口，跨站 `403 / 1008`。
7. **限流**：申请 5/小时、校验与重置 10/15 分钟、邮箱 60 秒冷却；反向代理场景依赖既有 `TRUST_PROXY_HOPS`。
8. **传输**：令牌通过请求体而非 URL 传递；生产强制 `https` 前端基址与 `Secure` Cookie。
9. **缓存与 Referer**：三个接口 `Cache-Control: no-store`；全局 `Referrer-Policy: no-referrer`；重置页禁止渲染第三方资源。
10. **事务一致性**：令牌消费、密码更新、会话清除、审计写入在同一事务内，任一失败整体回滚，令牌保持可用。

## 十一、测试要点

### 11.1 后端单元测试（`server/tests/*.test.js`，无需数据库）

| 编号 | 用例 | 断言 |
| --- | --- | --- |
| T-1 | `generatePasswordResetToken` | 解码后 32 字节；两次生成不同；`hashPasswordResetToken` 为 64 位小写十六进制且与明文不同 |
| T-2 | 申请：邮箱存在且启用 | 调用 `invalidateByUserId` + `create`，`expiresAt` = now + TTL，调用 mailer 一次 |
| T-3 | 申请：邮箱不存在 | 无仓储写入、mailer 未调用、返回值与 T-2 深度相等 |
| T-4 | 申请：账号禁用 | 无写入、mailer 未调用、返回值同 T-3、写 failure 审计 |
| T-5 | 申请：mailer reject | 仍返回成功，`logger.error` 被调用，且记录中不含 `token` / `resetUrl` |
| T-6 | 冷却中间件 | 首次放行；60 秒内同邮箱拦截（不调用 next）；不同邮箱放行；键为摘要非明文 |
| T-7 | `verifyToken` | 未过期未使用 → `valid:true` 且返回 `expiresAt`；已用 / 过期 / 不存在 → `valid:false` |
| T-8 | `resetPassword` 成功 | `consume` = 1；`deleteAllByUserId` 与 `resetPassword` 被调用；返回 `reset:true`；审计 result=success |
| T-9 | `resetPassword` 令牌无效 | `consume` = 0 → 抛 `1020`，不调用密码更新与删除，事务回滚 |
| T-10 | `resetPassword` 密码不合规 | zod 返回 `400 / 1001`，错误文案与注册一致（含 72 字节用例） |
| T-11 | schema | 邮箱 trim + 小写；`token` 空串被拒；超长密码被拒 |
| T-12 | 错误码映射 | `DOMAIN_ERROR_STATUS[1020] === 401` |
| T-13 | env | 默认值正确；`MAIL_PROVIDER=mock` + `production` 启动失败；缺 `SMTP_HOST` 启动失败；`FRONTEND_BASE_URL` 非 https 启动失败 |
| T-14 | mailer mock | 生成目录与 `password-reset.jsonl`，内容含 `resetUrl`；`logger` 未被用于输出链接 |
| T-15 | mailer smtp | 注入假 transporter，断言收件人、主题、正文含链接与有效期（不发起真实网络请求） |

### 11.2 后端集成测试（`server/tests/integration/password-reset.http.test.js`，`npm run test:db`）

| 编号 | 用例 | 断言 |
| --- | --- | --- |
| I-1 | 完整链路 | 注册 → 申请（mock 文件取链接）→ verify `valid:true` → reset `200` → 旧密码登录 `401` → 新密码登录 `200` → 旧 Cookie 刷新 `401` |
| I-2 | 邮箱不存在 | 与 I-1 第一步响应 `status`、`code`、`message`、`data` 完全一致；`password_reset_tokens` 无记录 |
| I-3 | 同一令牌二次使用 | 第二次 `401 / 1020` |
| I-4 | 申请两次后用旧令牌 | `401 / 1020`（旧令牌 `used_at` 已置位） |
| I-5 | 过期令牌 | SQL 回填 `expires_at = UTC_TIMESTAMP() - INTERVAL 1 MINUTE` → `401 / 1020` |
| I-6 | 并发同一令牌 | `Promise.all` 两次 → 一次 `200`、一次 `401 / 1020`；`refresh_tokens` 为空 |
| I-7 | 重置后两台设备 | 两个 refresh token 均刷新失败 |
| I-8 | 跨站 Origin | `403 / 1008` |
| I-9 | 限流 | 申请第 6 次 `429 / 1003`；重置第 11 次 `429 / 1003`（阈值从 env 读取，禁止硬编码） |
| I-10 | 清理任务 | 过期记录在 `deleteExpired` 后被删除，未过期记录保留 |
| I-11 | 迁移回滚 | `016` up → down 后表不存在，`users` 数据不受影响 |

### 11.3 前端测试（`client/tests/*.spec.ts`，Vitest）

| 编号 | 用例 | 断言 |
| --- | --- | --- |
| F-1 | `api/auth` | 三个函数的 URL、方法、载荷正确；`verifyResetToken` 带 `silent` |
| F-2 | `ForgotPasswordView` | 提交成功展示统一文案、不区分邮箱是否存在；按钮进入倒计时；失败展示错误 |
| F-3 | `ResetPasswordView` 无 token | 直接渲染失效态，无表单，提供「重新申请」链接，不发出请求 |
| F-4 | `ResetPasswordView` verify=false | 渲染失效态；`1020` 不触发全局 toast（`ElMessage.error` 未被调用） |
| F-5 | `ResetPasswordView` 提交成功 | 调用 `resetPassword`；跳转 `login`；`route.query.token` 被清除；未写入 storage |
| F-6 | 表单规则 | 密码不一致、短于 8 位、纯数字、UTF-8 超 72 字节均被拦截并给出文案 |
| F-7 | 路由 | 未登录可访问两个页面；已登录访问被重定向到 `/dashboard` |

### 11.4 手工验收清单

- 开发环境申请后能在 `server/var/mail-outbox/password-reset.jsonl` 取到完整链接；日志中检索不到令牌与链接。
- 浏览器地址栏完成重置后不再残留 `token` 参数。
- 重置页刷新后仍能完成重置（令牌仅来自 URL）。

## 十二、对既有规格的修订点

| 对象 | 修订内容 |
| --- | --- |
| L3-BPC-SPEC-001 §3 错误码表 | 追加 `401 / 1020 / 重置链接无效或已过期，请重新申请` |
| L3-BPC-SPEC-001 §4.2 前端落点 | `LoginView.vue` 增加「忘记密码？」入口；新增两个 guest 页面路由 |
| L3-BPC-SPEC-001 §3.7 CSRF | 无需改动：三个新写接口自动受 `/api/auth` 的 Origin 校验保护 |
| L3-BPC-SPEC-004 §8 审计 | 审计模块清单追加 `auth.password`；`audit_logs.module` 为 `VARCHAR(64)`，不新增迁移 |
| L3-BPC-REQ-002 验收 5 | 明确「mock 通道以本地文件形式可读」，不以日志形式输出（D-5） |

## 十三、分阶段实施

| 阶段 | 内容 | 完成标志 |
| --- | --- | --- |
| P-1 | 迁移 016 + 仓储 + env 配置 + 错误码 | `npm test`、`npm run test:db` 中新增仓储/配置用例通过 |
| P-2 | mailer 抽象（mock + smtp）+ 模板 | 单测 T-14 / T-15 通过 |
| P-3 | service + controller + routes + 审计 + 清理任务 | 单测与集成测试 I-1 ~ I-10 通过 |
| P-4 | 前端两个页面 + 登录页入口 + silent 拦截器 | 前端单测 F-1 ~ F-7 通过，`vue-tsc` 无新增错误 |
| P-5 | 手工验收 + 评审文档 | REVIEW 结论为通过 |

## 十四、待确认项

| 编号 | 问题 | 当前默认 |
| --- | --- | --- |
| C-1 | 禁用账号（`status='disabled'`）在申请阶段不发信、但仍允许用已有链接完成重置，是否符合预期？替代方案是重置接口也拒绝（但会与 `1020` 语义混淆） | 采用 D-7 |
| C-2 | 生产环境是否强制 `FRONTEND_BASE_URL` 为 `https`？（现有开发环境为 `http://localhost:5173`） | 强制 https |
| C-3 | 是否需要「密码已重置」通知邮件？本期未发 | 不发 |
| C-4 | 申请接口是否需要同时保留「每邮箱每天 N 次」上限（防同一账号被反复轰炸）？现有仅 60 秒冷却 + IP 限流 | 不新增 |
| C-5 | 重置页 HTML 的 `Cache-Control: no-store` 由谁下发（Nginx / Vite）？本期只有 `no-referrer` 与接口 `no-store` | 列入部署清单 |
| C-6 | `verify` 是否需要在响应中返回 `expiresAt`（前端可展示剩余时间）？ | 返回 |

## 十五、变更记录

| 日期 | 版本 | 说明 |
| --- | --- | --- |
| 2026-12-20 | v1.0 | 初稿：基于 L3-BPC-REQ-002 v1.0 拆解，确定令牌为一次性链接、mailer 抽象 + mock 落文件、复用条件更新保证一次性、重置后物理删除 refresh token 并自增 `token_version`、迁移编号 016 |
| 2026-12-20 | v1.0（评审通过） | 用户确认通过，进入实施；同步修订 L3-BPC-SPEC-001 错误码表（追加 1020）与 L3-BPC-SPEC-004 审计模块枚举（追加 `auth.password`） |
