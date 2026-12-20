# L3-BPC-SPEC-001 用户注册

- 关联需求：L3-BPC-REQ-001 用户注册
- 状态：已评审（2026-12-14，v1.14；L3-BPC-REVIEW-004 结论通过，P0/P1 已闭环，T-8/T-9/T-10/T-12 测试覆盖缺口已补齐，见 L3-BPC-REVIEW-004 第十二章补记）；**v1.15 待评审**（2026-12-18，承接 L3-BPC-SPEC-004 v1.3 §7.3 的账号状态、登录审计与 `/me` 扩展修订点，见 §3.8）；**v1.16 待评审**（2026-12-18，L3-BPC-REVIEW-005 §七/§八 安全加固：payload 必须含 `exp`、生产环境显式配置 `ALLOWED_ORIGINS` 与 `TRUST_PROXY_HOPS`）；**v1.17 待评审**（2026-12-18，L3-BPC-REVIEW-005 §九 安全加固：`token_version` 令牌吊销、`iss`/`aud` 用途隔离、账号维度登录节流，需先执行迁移 015）
- 适用分层：后端 `routes → controllers → services → repositories`，前端 `views → api`

## 一、范围
实现邮箱 + 密码注册、登录、refresh token 轮换与登出删除的服务端接口，以及注册页、登录页与登录态管理。注册成功签发 access token；登录成功签发 access token + refresh token。refresh token 通过 httpOnly 会话 Cookie 下发，前端仅在内存保存 access token。不含邮箱验证与第三方登录。

## 二、数据模型

### 2.1 表 `users`

| 字段 | 类型 | 约束 | 说明 |
| --- | --- | --- | --- |
| id | BIGINT UNSIGNED | PK, AUTO_INCREMENT | 用户主键 |
| email | VARCHAR(320) | NOT NULL | 邮箱，统一小写存储 |
| password_hash | VARCHAR(100) | NOT NULL | bcrypt 哈希，固定 60 字符，预留长度 |
| token_version | INT UNSIGNED | NOT NULL DEFAULT 0 | 访问令牌版本号，递增即作废该用户已签发的全部 access token（迁移 015） |
| created_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | 创建时间 |
| updated_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | 更新时间 |

- 唯一索引：`uk_users_email (email)`
- 字符集：`utf8mb4` / `utf8mb4_general_ci`
- 邮箱入库前 `trim` + 转小写，保证大小写不产生重复账号
- 账号状态、显示名、组织、租户与 `last_login_at` 由 L3-BPC-SPEC-004 迁移 004 追加；本规格只**消费** `users.status` 与 `users.last_login_at`，不定义其维护接口（写入路径属 L3-BPC-SPEC-004）

### 2.2 领域对象
```text
User { id: number, email: string, createdAt: string }

// v1.15：仅 /api/auth/me 使用的读模型，User 基础对象不变
MeProfile {
  ...User,
  displayName: string,
  tenantId: number,
  organizationId: number | null,
  status: 'enabled' | 'disabled',
  roles: RoleRef[],
  effectivePermissions: string[] | null,
  permissionsDeterminable: boolean
}
RoleRef { id: number, code: string, name: string, isBuiltIn: boolean, baseScope: 'self'|'org'|'subtree'|'all' }
```
`password_hash` 仅存在于数据层，不进入接口响应。`MeProfile` 的字段定义以 §3.8 为准。

### 2.3 表 `refresh_tokens`

| 字段 | 类型 | 约束 | 说明 |
| --- | --- | --- | --- |
| id | BIGINT UNSIGNED | PK, AUTO_INCREMENT | 主键 |
| user_id | BIGINT UNSIGNED | NOT NULL, FK → users.id, ON DELETE CASCADE | 所属用户 |
| token_hash | CHAR(64) | NOT NULL, UNIQUE | refresh token 的 SHA-256 十六进制摘要，不存明文 |
| expires_at | DATETIME | NOT NULL | 过期时间 |
| revoked_at | DATETIME | NULL | 吊销时间，NULL 表示有效 |
| created_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | 创建时间 |
| updated_at | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | 更新时间 |

- 索引：`uk_refresh_tokens_token_hash`、`idx_refresh_tokens_user_id`
- 迁移脚本：`server/migrations/002_create_refresh_tokens.sql`、`003_add_refresh_tokens_updated_at.sql`

## 三、接口契约

### 3.1 注册
- 方法 / 路径：`POST /api/auth/register`
- 限流：单 IP 10 次 / 小时

请求体：
```json
{ "email": "user@example.com", "password": "abc12345" }
```

请求校验（zod）：
- `email`：string，trim、转小写、email 格式、max 320
- `password`：string，8–64 位，必须同时含字母与数字；禁止前后空白被静默截断（不满足则拒绝）
- `password`：UTF-8 编码后不得超过 72 字节（bcrypt 输入上限）；超限直接返回 400 / 1001「密码 UTF-8 长度不能超过 72 字节」，避免 bcrypt 静默截断导致「注册密码」与「实际校验密码」不一致

成功响应 `201`：
```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "id": 1,
    "email": "user@example.com",
    "createdAt": "2026-12-13T10:00:00.000Z",
    "token": "<jwt>",
    "tokenType": "Bearer",
    "expiresIn": 900
  }
}
```

- `token`：JWT，HS256 签名，payload 仅含 `sub`（用户 id 字符串）、`email`、`iat`、`exp`，禁止放入密码或哈希
- `expiresIn`：access token 有效期，单位秒，默认 900（15 分钟），由 `JWT_EXPIRES_IN` 配置；refresh token 上线前保持短有效期
- 注册接口不返回 refresh token，refresh token 仅在登录时签发

失败响应（结构统一 `{ code, message, data: null }`）：

| HTTP | code | 场景 | message 示例 |
| --- | --- | --- | --- |
| 400 | 1001 | 参数校验失败 | 邮箱格式不正确 / 密码需为 8-64 位且包含字母和数字 |
| 401 | 1005 | 登录凭据错误 | 邮箱或密码错误（不区分账号是否存在） |
| 401 | 1006 | refresh token 无效、过期或已吊销 | refresh token 无效或已过期 |
| 401 | 1007 | access token 缺失、无效或过期 | 缺少访问令牌 / 访问令牌无效或已过期 |
| 401 | 1010 | 账号已被禁用 | 账号已被禁用，请联系管理员（v1.15 新增） |
| 401 | 1020 | 重置链接无效 | 重置链接无效或已过期，请重新申请（L3-BPC-SPEC-002 v1.0 新增） |
| 409 | 1002 | 邮箱已存在 | 该邮箱已被注册 |
| 403 | 1008 | 写请求 `Origin` 不在允许范围 | 请求来源不被允许 |
| 429 | 1003 | 触发限流 | 请求过于频繁，请稍后再试 |
| 404 | 1009 | 未匹配到任何路由 | 接口不存在 |
| 500 | 5000 | 服务端异常 | 服务异常，请稍后再试 |

### 3.2 幂等与并发
- 以 `email` 唯一索引为最终裁决，`ER_DUP_ENTRY` 统一转换为 409，不依赖「先查后插」
- 同一邮箱并发注册仅一条成功

### 3.3 登录
- 方法 / 路径：`POST /api/auth/login`
- 限流：单 IP 10 次 / 15 分钟（`LOGIN_RATE_LIMIT_MAX` 可配置）
- 账号维度节流（v1.17）：同一邮箱连续失败 `LOGIN_ACCOUNT_MAX_FAILURES`（默认 10）次后，在 `LOGIN_ACCOUNT_WINDOW_MINUTES`（默认 15 分钟）内一律返回 `429 / 1003`，登录成功即清零；计数键为邮箱 SHA-256 摘要，与账号是否存在无关，因此 429 不构成账号枚举信标。仅拦截 IP 维度挡不住的「多 IP 打同一账号」密码喷洒；多实例部署时各实例独立计数（与现有 IP 限流一致，未引入共享存储）

请求体：
```json
{ "email": "user@example.com", "password": "abc12345" }
```

请求校验（zod）：
- `email`：string，trim、转小写、email 格式、max 320
- `password`：非空、max 64 字符且 UTF-8 不超过 72 字节；登录不做复杂度校验，复杂度仅在注册时约束

成功响应 `200`（响应头含 `Cache-Control: no-store`，避免中间层缓存含令牌的响应）：
```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "id": 1,
    "email": "user@example.com",
    "createdAt": "2026-12-13T10:00:00.000Z",
    "token": "<jwt>",
    "tokenType": "Bearer",
    "expiresIn": 900
  }
}
```

同时通过 `Set-Cookie` 下发 refresh token：

```text
Set-Cookie: bpc_refresh_token=<opaque-token>; Path=/api/auth; HttpOnly; SameSite=Strict
```

- `refreshToken` 为 32 字节随机值的 base64url 编码，不携带任何用户信息
- 响应体**不再返回** refresh token，页面脚本无法读取
- Cookie 为**会话 Cookie**（不设置 `Max-Age` / `Expires`），关闭浏览器即失效；服务端记录的有效期由 `REFRESH_TOKEN_TTL_DAYS`（默认 1 天）约束，两者取先到者
- Cookie 属性：`HttpOnly`、`Path=/api/auth`、`SameSite=Strict`，生产环境（`NODE_ENV=production`）追加 `Secure`；不使用 `Domain`，仅限当前站点
- 账号不存在与密码错误返回相同 `401 / 1005 / 邮箱或密码错误`，且账号不存在时仍执行一次 bcrypt 校验，避免时间侧信道枚举邮箱
- 密码比对通过后校验 `users.status`：`disabled` 返回 `401 / 1010`，不签发 access token、不下发 Cookie；该判定位于 bcrypt 之后，避免把 `1010` 变成账号存在性探针
- 登录成功更新 `users.last_login_at`（更新失败不阻断登录）并写成功审计；登录失败（未知邮箱或密码错误）写 failure 审计，`actor_user_id` 可为 NULL，禁止记录密码与 token。审计契约见 L3-BPC-SPEC-004 §8

### 3.4 刷新 token
- 方法 / 路径：`POST /api/auth/refresh`
- 限流：单 IP 每分钟 `REFRESH_RATE_LIMIT_MAX` 次（默认 60），超限 `429 / 1003`
- 凭据：从 Cookie `bpc_refresh_token` 读取，**不接受请求体**；请求体字段被忽略
- 成功响应 `200`：响应体字段同登录成功响应（新的 access token，不含 refresh token），响应头含 `Cache-Control: no-store`，并通过 `Set-Cookie` 下发轮换后的 refresh token

失败：`401 / 1006`，消息统一为 `refresh token 无效或已过期`（含 Cookie 缺失、过期、已吊销、重用等全部情况）。

轮换规则：
1. 校验 token 哈希存在、未吊销、未过期
2. 以原子 UPDATE 消费旧 token（`revoked_at IS NULL AND expires_at > UTC_TIMESTAMP()`），并发刷新仅一次成功
3. 旧 token 一旦被重复使用，判定为泄露，吊销该用户全部有效 refresh token
4. 成功刷新后签发新 refresh token，有效期重新计算
5. 前端约束：同一浏览器多标签页共享同一 Cookie，各标签页必须通过 Web Locks API（锁名 `bpc-auth-session`）串行化刷新与登出，禁止并发轮换同一 token；不支持 Web Locks 的环境退化为标签页内单飞（详见 §4.3）
6. 消费旧 token 后、签发新 token 前校验 `users.status`：`disabled` 时删除该用户全部 refresh token 并返回 `401 / 1010`，不下发新 Cookie、不写新记录（v1.15）

### 3.5 受保护接口示例：获取当前用户
- 方法 / 路径：`GET /api/auth/me`
- 鉴权：`Authorization: Bearer <access token>`，由 `middlewares/authenticate.js` 校验
- 中间件要求：显式 `algorithms: ['HS256']`；校验失败统一返回 `401 / 1007`，不区分「缺少」「签名错误」「过期」，避免泄露细节；载荷必须同时具备字符串型 `sub`、`email` 与数值型 `exp`——`jsonwebtoken` 仅在 `exp` 存在时校验它，缺失 `exp` 的 token 会永不过期，故中间件显式拒绝（v1.16）；令牌须携带 `iss=bpc-auth`、`aud=bpc-api`（v1.17，用途隔离，避免同密钥签发的重置令牌被当作 access token 使用）与 `ver`（令牌版本号，与 `users.token_version` 比对，不一致即 `401 / 1007`——改密递增版本号即可立即作废该用户全部已签发令牌；缺失 `ver` 按 0 处理，兼容升级前签发的令牌）

成功响应 `200`（基础字段不变，v1.15 起增量扩展，类型约定见 §3.8）：
```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "id": 1,
    "email": "user@example.com",
    "createdAt": "2026-12-13T10:00:00.000Z",
    "displayName": "张三",
    "tenantId": 1,
    "organizationId": null,
    "status": "enabled",
    "roles": [
      { "id": 1, "code": "super_admin", "name": "超级管理员", "isBuiltIn": true, "baseScope": "all" }
    ],
    "effectivePermissions": ["role:read"],
    "permissionsDeterminable": true
  }
}
```

失败：
- 缺少或格式错误的 `Authorization`：`401 / 1007 / 缺少访问令牌`
- token 无效、算法不符或过期：`401 / 1007 / 访问令牌无效或已过期`
- token 有效但用户已被删除：`404 / 1004 / 用户不存在`
- 账号在 token 有效期内被禁用：仍返回 `200`，`data.status='disabled'`（无状态 JWT 的 15 分钟边界，见 §3.8）

### 3.6 登出（删除 refresh token 记录）
- 方法 / 路径：`POST /api/auth/logout`
- 限流：单 IP 每分钟 `REFRESH_RATE_LIMIT_MAX` 次（默认 60），超限 `429 / 1003`
- 鉴权：无需 access token；凭 Cookie `bpc_refresh_token` 删除该会话记录，避免 access token 过期后无法登出
- 请求体：无
- 成功响应 `200`：`{ "code": 0, "message": "ok", "data": null }`，并下发清除 Cookie 的响应头：

```text
Set-Cookie: bpc_refresh_token=; Path=/api/auth; HttpOnly; SameSite=Strict; Max-Age=0
```

行为约定：
1. 仅删除 Cookie 中的 refresh token 记录（物理删除，不在库中保留已登出的 token），不影响该用户其他设备会话
2. 幂等：Cookie 缺失或记录已不存在时，同样返回 200 并清除 Cookie，不泄露 token 是否存在
3. access token 为无状态 JWT，登出后在其剩余有效期内仍可访问受保护接口，最长 15 分钟；如需即时失效需引入黑名单或缩短有效期
4. 本接口不再因参数缺失返回 400 / 1001
5. 刷新轮换产生的旧 token 仍以 `revoked_at` 保留，用于重用检测；登出属于用户显式结束会话，直接删除记录
6. 定时清理：服务启动时及每 `TOKEN_CLEANUP_INTERVAL_MINUTES`（默认 60 分钟）删除 `expires_at` 已过的记录；已吊销但未过期的记录保留至过期，以维持重用检测

### 3.7 CSRF 与 Cookie 防护
1. refresh token Cookie 设置 `SameSite=Strict`，跨站请求不会携带，作为 CSRF 的主要防线
2. `Path=/api/auth`：Cookie 仅随认证端点发送，业务接口不携带 refresh token
3. `HttpOnly`：禁止 `document.cookie` 读取；前端不存储 refresh token
4. 服务端对 `/api/auth` 下所有非 GET 请求校验 `Origin`，满足任一条件放行：无 `Origin`（非浏览器客户端）、`Origin` 与请求 `Host` 同主机（兼容反向代理与 TLS 终结）、命中 `ALLOWED_ORIGINS` 白名单（环境变量，逗号分隔，开发环境默认 `http://localhost:5173,http://127.0.0.1:5173`）；否则返回 `403 / 1008`。**生产环境（`NODE_ENV=production`）必须显式配置 `ALLOWED_ORIGINS`，未配置即启动失败，不得退回开发默认值；且不允许使用通配符 `*`（v1.16）**
5. 不使用 `Access-Control-Allow-Origin: *`；跨域部署时必须显式配置 `ALLOWED_ORIGINS`

### 3.8 账号状态、登录审计与权限载荷（v1.15，承接 L3-BPC-SPEC-004 §7.3）

1. **状态校验点**：登录（§3.3）与刷新（§3.4）必须校验 `users.status='enabled'`，`disabled` 统一返回 `401 / 1010`。`/me` 不拦截，仅回传 `status`，以维持「禁用后 access token 在剩余寿命内仍有效」的既有边界。
2. **吊销责任划分**：禁用账号、重置密码由 L3-BPC-SPEC-004 的写接口在同一事务内调用 `refreshTokenRepository.revokeAllByUserId(userId, connection)`；本规格的刷新路径只在检测到禁用时兜底清空该用户全部 token。
3. **登录审计**：成功与失败都写审计（`module='auth.login'`，`action='auth.login.success' / 'auth.login.failure'`）；未知邮箱时 `actor_user_id` 为 NULL，由 `actor_email_snapshot` 记录输入邮箱；禁止记录密码、access/refresh token、Cookie。审计为 best-effort，失败只记 `logger.error`，不影响登录响应（契约见 L3-BPC-SPEC-004 §8）。
4. **`last_login_at`**：仅登录成功时更新，更新失败不阻断登录；刷新不更新。
5. **权限载荷**：`roles` 返回该用户全部**启用**角色（禁用角色不返回）；`effectivePermissions` 仅在可判定场景返回数组——存在 `super_admin`（`is_built_in=1`）或恰好 1 个启用角色时为其能力码集合，否则返回 `null` 且 `permissionsDeterminable=false`。禁止在此字段做多角色并集/交集（L3-BPC-SPEC-005 §6.3；Q-2 未裁决）。
6. **类型兼容**：`id` 保持既有 `number`，新增 `tenantId`、`organizationId`、`roles[].id` 同样用 `number`；L3-BPC-SPEC-004 §6.1 的「BIGINT 以十进制字符串返回」仅适用于 `/api/system/**`。前端 `UserProfile` 类型同步追加字段，旧字段类型不变（NFR-7）。
7. **语义区分**：`effectivePermissions: []` 表示「可判定但无任何权限」，与 `null`（不可判定）不同，消费方不得混用。

## 四、实现落点

### 4.1 后端（server/src）
| 层 | 文件 | 职责 |
| --- | --- | --- |
| routes | `routes/auth.routes.js` | 注册 / 登录 / 刷新 / 登出路由映射，注册与登录挂载校验与限流中间件（刷新、登出各挂独立限流） |
| controllers | `controllers/auth.controller.js` | 提取参数与 Cookie、下发 / 清除 refresh Cookie、返回 201/200 与统一响应 |
| services | `services/auth.service.js` | 注册、登录校验、refresh token 轮换与重用检测（不含 SQL）；v1.15 增加登录/刷新的账号状态校验与登录审计调用 |
| repositories | `repositories/user.repository.js` | 按邮箱/ID 查询、插入用户、按 ID 读取 `status`/`tenant_id`、更新 `last_login_at`，参数化 SQL |
| repositories | `repositories/refresh-token.repository.js` | refresh token 写入、按哈希查询、原子消费、按用户吊销、按哈希删除 |
| schemas | `schemas/auth.schema.js` | 注册、登录入参 zod 规则（刷新与登出参数来自 Cookie，不再校验请求体） |
| utils | `utils/password.js` | bcrypt 哈希封装（cost 12），禁止对外暴露哈希值 |
| utils | `utils/token.js` | JWT 签发（HS256）与 refresh token 生成 / SHA-256 摘要 |
| utils | `utils/refresh-cookie.js` | refresh token Cookie 的读取、下发与清除（属性集中定义） |
| services | `services/audit.service.js`（L3-BPC-SPEC-004 提供） | 登录成功/失败审计的 best-effort 写入，v1.15 起由 `auth.service` 调用 |
| middlewares | `middlewares/origin-check.js` | `/api/auth` 写请求 Origin 校验（CSRF 纵深防御） |
| server | `server.js` | 启动 HTTP 服务、优雅关闭、定时清理过期 refresh token |
| migrations | `migrations/002_create_refresh_tokens.sql` | refresh_tokens 表结构 |
| middlewares | `middlewares/authenticate.js` | Bearer access token 校验，算法白名单，注入 `req.auth` |

- 密码哈希：bcrypt 算法（`bcryptjs` 实现），成本因子 12；明文仅在服务层内存中短暂存在，不记日志
- 错误映射：服务层抛 `DomainError`，由全局错误中间件映射 `1002 → 409`、`1004 → 404`、`1005/1006 → 401`
- 校验失败由统一错误中间件输出 400 + code 1001

### 4.2 前端（client/src）
| 文件 | 职责 |
| --- | --- |
| `api/auth.ts` | 封装 register / login / logout / fetchMe，定义请求与响应 TS 类型（响应不含 refresh token） |
| `api/http.ts` | 请求注入内存中的 Bearer token；`withCredentials` 携带 Cookie；启动静默刷新；401/1007 时单飞刷新并重放原请求，刷新失败清空内存 token 并跳转登录 |
| `utils/access-token.ts` | access token 的**内存**读写与清理，不落 localStorage / sessionStorage |
| `utils/auth-lock.ts` | 跨标签页互斥：以 Web Locks（`bpc-auth-session`）串行化刷新与登出，不支持时退化为标签页内直接执行 |
| `stores/auth.ts` | Pinia 登录态：登录、启动静默恢复（凭 Cookie 调 refresh）、加载资料、登出、清理 |
| `main.ts` | 挂载前执行一次静默恢复，使刷新页面后仍保持登录态 |
| `router/index.ts` | `/profile` 需登录，`/login`、`/register` 仅未登录可访问；未登录访问受保护页带 redirect |
| `views/RegisterView.vue` | 邮箱、密码、确认密码表单；Element Plus 校验；提交中禁用按钮；成功提示后跳转登录页 |
| `views/LoginView.vue` | 邮箱 + 密码登录；成功后按 `redirect` 参数跳转，默认 `/profile` |
| `views/ProfileView.vue` | 调用 `/api/auth/me` 展示邮箱与注册时间；提供退出登录入口 |

### 4.3 前端登录态行为
1. 登录成功后 access token 只写入内存（Pinia + 模块变量）；refresh token 由服务端通过 `Set-Cookie` 下发，页面脚本不可读
2. 页面加载（含刷新）时先静默调用 `POST /api/auth/refresh`（自动携带 Cookie）：成功则恢复登录态并拉取资料；失败视为未登录，不弹出错误提示
3. 访问受保护页面时若无 access token，重定向 `/login?redirect=<原路径>`
4. 业务请求返回 401/1007 时，自动凭 Cookie 刷新一次并重放原请求；并发 401 共享同一次刷新
5. 刷新失败则清空内存 token，提示「登录已过期，请重新登录」并跳转 `/login`
6. 登出只需调用 `POST /api/auth/logout`（无请求体），服务端删除该 token 记录并清除 Cookie；无论请求成败都清空内存状态并返回登录页
   - 已知边界：若登出请求被限流（429）或网络失败，服务端会话可能仍存活，用户再次刷新页面会被静默恢复为已登录。本期接受该取舍，前端不额外做本地失效标记
7. 会话 Cookie 无 `Max-Age`：关闭浏览器即失效，需重新登录；页面刷新仍保持登录；同一浏览器多标签页共享登录态
8. access token 不落任何浏览器存储，XSS 无法窃取 refresh token；刷新页面后 access token 由静默刷新重新签发
9. 多标签页共享登录态：`restoreSession()` 与 `logout()` 均通过 `withAuthLock()` 获取跨标签锁 `bpc-auth-session` 后执行，同一时刻只有一个标签页使用 refresh Cookie，避免并发轮换触发服务端重用检测而全量吊销；锁内失败按单一会话失效处理，不得静默重试
10. 不支持 Web Locks 的浏览器退化为标签页内单飞（同一标签页内刷新请求合并），此时跨标签并发仍可能触发重用检测，属已知降级行为

边界状态：
- 提交中：按钮 loading，禁止重复提交
- 失败：按后端 code 展示对应提示，字段级错误回填到表单项
- 成功：提示「注册成功」并跳转 `/login`

## 五、安全要点
1. 密码永不出现在响应、日志与错误信息中；日志字段脱敏
2. 邮箱唯一性依赖数据库索引，避免 TOCTOU
3. 注册接口独立限流，与全局 API 限流叠加
4. 错误响应不暴露 SQL、堆栈与内部路径
5. 所有 SQL 参数化，禁止拼接
6. `JWT_SECRET` 至少 32 个字符，仅从环境变量读取；禁止硬编码或提交到版本库
7. token 只包含 `sub`、`email` 与标准时间声明，不携带任何敏感字段
8. 后续鉴权中间件验签时必须显式传入 `algorithms: ['HS256']` 白名单，禁止接受 `none` 或其他算法，防止算法混淆攻击
9. refresh token 只存 SHA-256 摘要，不存明文；数据库中泄露也无法直接使用
10. refresh token 每次刷新轮换；已吊销 token 被重复使用时，吊销该用户全部有效 token
11. 登录错误不区分「账号不存在」与「密码错误」，并对不存在的账号执行等量 bcrypt 校验，降低枚举风险
12. 登录接口独立限流，与全局 API 限流叠加
13. refresh token 仅通过 httpOnly Cookie 下发，响应体不含 refresh token；`SameSite=Strict`、`Path=/api/auth`，生产环境 `Secure`，不设置 `Max-Age`（会话级）
14. `/api/auth` 写请求校验 `Origin`：同源或命中 `ALLOWED_ORIGINS` 白名单才放行，否则 `403 / 1008`
15. access token 仅存前端内存，不写 localStorage / sessionStorage；登出、刷新失败时立即清除
16. 日志脱敏字段覆盖 `token`、`refreshToken`、`authorization`、`cookie`；错误对象（`err`）的自有属性及 `err.config.headers` 中的同名敏感字段同样脱敏
17. Cookie 值不进入日志与错误响应
18. 登录、刷新均校验 `users.status`；禁用账号返回 `401 / 1010`，且禁用动作（L3-BPC-SPEC-004）在同一事务内删除该用户全部 refresh token（v1.15）
19. 登录审计只记录邮箱快照与结果，禁止记录密码、token、Cookie；未知邮箱的失败登录 `actor_user_id` 为空（v1.15）
20. 生产环境必须显式配置 `TRUST_PROXY_HOPS`（无反向代理时显式填 `0`），未配置即启动失败；否则 `req.ip` 恒为代理地址，全部客户端退化为共用一个限流桶，既误伤正常用户也可被低成本打满导致全站无法登录（v1.16）

## 六、测试要点
| 编号 | 用例 | 预期 |
| --- | --- | --- |
| T-1 | 合法邮箱 + 合规密码 | 201，返回 id/email/token，库中 password_hash 为 bcrypt 且 ≠ 明文 |
| T-2 | 邮箱格式非法 | 400 / code 1001，不写库 |
| T-3 | 密码 7 位、纯字母、纯数字 | 400 / code 1001 |
| T-4 | 密码 64 位合规 | 201 |
| T-5 | 邮箱重复（大小写不同） | 409 / code 1002 |
| T-6 | 并发提交同一邮箱 | 一条 201，一条 409 |
| T-7 | 超限流阈值 | 429 / code 1003 |
| T-8 | 响应与日志检查 | 无密码明文 |
| T-9 | 前端：空表单、非法邮箱、两次密码不一致 | 前端拦截，不发请求 |
| T-10 | 前端：服务端 409 | 展示「该邮箱已被注册」 |
| T-11 | 签发 token | 可被 `JWT_SECRET` 验证，`sub` 为用户 id、`email` 正确，`exp - iat = JWT_EXPIRES_IN`，payload 不含密码 |
| T-12 | `JWT_SECRET` 缺失或少于 32 字符 | 启动失败并输出明确原因 |
| T-13 | 正确邮箱 + 密码登录 | 200，响应体返回 access token 且不含 refresh token；`Set-Cookie` 下发 refresh token，库中仅存其哈希 |
| T-14 | 密码错误 / 邮箱不存在 | 均返回 401 / 1005，消息一致 |
| T-15 | 携带 refresh Cookie 刷新 | 200，返回新 access token，`Set-Cookie` 轮换新 token，旧 token 被吊销 |
| T-16 | 重复使用已吊销的 refresh Cookie | 401 / 1006，且该用户全部有效 refresh token 被吊销 |
| T-17 | refresh token 过期、不存在或无 Cookie | 401 / 1006 |
| T-18 | 登录接口超限流阈值 | 429 / 1003 |
| T-19 | 携带有效 access token 访问 `/api/auth/me` | 200，返回 id、email、createdAt |
| T-20 | 无 token、格式错误、签名错误、过期 token | 401 / 1007 |
| T-21 | 使用 HS512 或 alg=none / None / NONE 等大小写变形的 token | 401 / 1007（算法白名单严格匹配） |
| T-22 | token 有效但用户已删除 | 404 / 1004 |
| T-23 | 携带 refresh Cookie 登出 | 200，`Set-Cookie` 清除 Cookie（Max-Age=0），数据库中该 token 记录被物理删除，再次刷新返回 401 |
| T-24 | 重复登出、无 Cookie 登出 | 均返回 200，且不影响其他 token |
| T-25 | 无 Cookie 调用刷新 | 401 / 1006 |
| T-26 | 登录成功后跳转 `/profile` 并展示邮箱 | 页面正确渲染；Cookie 中存在 refresh token 且 `HttpOnly`，`document.cookie` 不可见 |
| T-27 | 刷新页面后直接访问 `/profile` | 凭 Cookie 静默恢复登录态，不跳转登录页 |
| T-28 | access token 过期后发起业务请求 | 自动刷新一次并重放，用户无感知 |
| T-29 | refresh Cookie 已失效时访问受保护页 | 清空内存 token、提示过期并跳转 `/login` |
| T-30 | 点击退出登录 | 服务端删除该 token 记录，Cookie 被清除，返回 `/login` |
| T-31 | 关闭浏览器后重新打开 | 会话 Cookie 已失效，访问受保护页跳转 `/login` |
| T-32 | 跨站 `Origin` 调用 `/api/auth/login`、`/refresh`、`/logout` | 403 / 1008，不产生副作用 |
| T-33 | 检查登录与刷新响应头 | Cookie 含 `HttpOnly`、`SameSite=Strict`、`Path=/api/auth`，无 `Max-Age`/`Expires`；生产含 `Secure` |
| T-34 | 检查登录与刷新响应体 | 不含 `refreshToken`、`refreshTokenExpiresIn` 字段 |
| T-35 | 前端：多标签页同时打开 / 并发刷新 | 刷新与登出经 Web Locks（`bpc-auth-session`）串行执行：任一时刻仅一个标签页持有 Cookie 发起刷新，等待方获得锁后各自用最新 Cookie 轮换，不触发重用检测（无需跨标签广播令牌） |
| T-36 | 服务端：同一 refresh token 并发刷新（竞态） | 恰好一次成功，另一次 401 / 1006；胜出的新 token 在检测到重用后同样失效（`npm run test:db` 执行） |
| T-37 | 访问不存在的路由 | 404 / 1009 / 接口不存在（与「资源不存在」1004 区分） |
| T-38 | 检查登录、刷新响应头 | 含 `Cache-Control: no-store`，含令牌的响应不被缓存 |
| T-39 | `/api/auth/refresh`、`/api/auth/logout` 超限流阈值 | 429 / 1003 |
| T-40 | 密码 UTF-8 超过 72 字节 | 400 / 1001「密码 UTF-8 长度不能超过 72 字节」，注册与登录一致 |
| T-41 | 已禁用账号凭正确密码登录 | 401 / 1010，无 access token、无 Set-Cookie |
| T-42 | 账号在 access token 有效期内被禁用后刷新 | 401 / 1010，该用户全部 refresh token 记录被删除 |
| T-43 | 登录成功 | `last_login_at` 更新；写 `auth.login.success` 审计 |
| T-44 | 未知邮箱与密码错误登录 | 均写 `auth.login.failure` 审计，未知邮箱 `actor_user_id` 为空；日志与审计均无密码、token、Cookie |
| T-45 | `GET /api/auth/me` | 旧字段（`id`/`email`/`createdAt`）类型与语义不变，新增字段齐全且 `id` 仍为 number |
| T-46 | 多角色且无 `super_admin` 的账号访问 `/me` | `effectivePermissions=null`、`permissionsDeterminable=false`；单角色时返回该角色能力码数组 |

测试入口：`npm test` 执行 `tests/*.test.js` 单元用例（不依赖数据库）；`npm run test:db` 执行 `tests/integration/*.test.js` 数据库集成用例（含路由级 HTTP、并发刷新竞态、token 清理），需 `.env` 中的 MySQL 可用。前端 `client: npm test`（vitest）覆盖 T-26～T-30、T-35。

## 七、待确认项
同 L3-BPC-REQ-001 假设 A-1 ~ A-3：注册即生效、密码 8–64 位含字母和数字、注册成功签发 access token（有效期 15 分钟，可配置）。登录与 refresh token 轮换已于 2026-12-13 追加实现：登录签发 access token（15 分钟）+ refresh token（1 天，每次轮换）；注册不返回 refresh token。前端登录态、登录/资料页面与登出交互已纳入本期实现。会话级登录：refresh token 存于 httpOnly 会话 Cookie（关闭浏览器或主动登出即失效），access token 仅存前端内存。

## 八、变更记录
| 日期 | 版本 | 说明 |
| --- | --- | --- |
| 2026-12-13 | v1.0 | 注册功能初稿 |
| 2026-12-13 | v1.1 | 注册成功签发 access token，有效期调整为 15 分钟 |
| 2026-12-13 | v1.2 | 追加登录接口与 refresh token 轮换（含重用检测） |
| 2026-12-13 | v1.3 | 追加 access token 鉴权中间件与受保护接口 `GET /api/auth/me` |
| 2026-12-13 | v1.4 | 追加登出接口 `POST /api/auth/logout`，按 refresh token 吊销会话 |
| 2026-12-13 | v1.5 | 实现前端登录页、登录态存储、自动刷新、路由守卫与退出登录 |
| 2026-12-13 | v1.6 | 按评审修复：refresh 事务化与用户级锁、登出改为凭 refresh token、补充 updated_at 与回滚脚本、修正范围表述 |
| 2026-12-13 | v1.7 | 会话级登录：token 改用 sessionStorage，关闭浏览器即失效；refresh token 有效期由 7 天调整为 1 天 |
| 2026-12-13 | v1.8 | 认证改为 httpOnly Cookie 方案：refresh token 走会话 Cookie（SameSite=Strict、Path=/api/auth、生产 Secure），响应体不再返回 refresh token；refresh/logout 改读 Cookie；新增 Origin 校验（403/1008）；access token 仅存内存 |
| 2026-12-13 | v1.9 | 登出改为物理删除 refresh token 记录（不保留已登出的 token）；刷新轮换的旧 token 仍保留 `revoked_at` 用于重用检测 |
| 2026-12-13 | v1.10 | 新增过期 refresh token 定时清理（启动时 + 每 60 分钟，可配置） |
| 2026-12-14 | v1.11 | 按 L3-BPC-REVIEW-002 修复：多标签页刷新/登出改用 Web Locks 串行化（T-35）；并发刷新竞态用例迁入 `tests/integration/` 由 `npm run test:db` 执行（T-36）；新增路由未匹配错误码 1009（T-37）；登录/刷新响应加 `Cache-Control: no-store`（T-38）；refresh 与 logout 增加独立限流（T-39）；密码增加 72 字节 UTF-8 上限校验（T-40）；补充 `.env.example` 配置项 |
| 2026-12-14 | v1.12 | 日志脱敏补充 `err.*` 路径（错误对象自有属性、`err.config.headers`、`err.response.config.headers`）；运行时验证错误对象中的 token/密码/Cookie 均输出 `[REDACTED]` |
| 2026-12-14 | v1.13 | 按 L3-BPC-REVIEW-003 修复 P2：补 T-39（refresh/logout 限流 HTTP 用例）、T-40 登录侧与 T-38 刷新响应头断言、跨标签锁三处接线断言；`tests/**/*.ts` 纳入 `vue-tsc` 类型检查（`vitest.config.ts` 因 vitest 内嵌 vite 与根 vite 类型冲突未纳入）；登录密码超长改用独立文案；T-35 措辞改为「串行轮换」；§4.3.6 记录登出遇 429 时服务端会话可能存活的边界 |
| 2026-12-14 | v1.14 | 补齐 T-8/T-9/T-10/T-12 自动化用例（`server/tests/logger.test.js`、`server/tests/env.test.js`、`client/tests/register-view.spec.ts`）；修复 `client/vitest.config.ts` 增加 `server.deps.inline: ['element-plus']` 使 el-form 校验在测试环境可用；后端 42/42、前端 7 文件 20 用例通过 |
| 2026-12-18 | v1.15 | 承接 L3-BPC-SPEC-004 v1.1 §7.3：新增错误码 401/1010；§3.3 登录增加状态校验（bcrypt 之后）与 `last_login_at`、登录审计；§3.4 刷新增加状态兜底与全量吊销；§3.5 `/me` 增量扩展（`displayName`/`tenantId`/`organizationId`/`status`/`roles`/`effectivePermissions`/`permissionsDeterminable`）；新增 §3.8 定义状态校验点、吊销责任划分、审计契约、权限载荷与 number 类型约定；§4.1 更新 `auth.service`/`user.repository` 职责并引入 L3-BPC-SPEC-004 的 `audit.service`；§五新增第 18/19 条；测试新增 T-41～T-46。 |
| 2026-12-18 | v1.16 | 按 L3-BPC-REVIEW-005 §七/§八安全加固（无接口契约变化）：§3.5 中间件要求载荷必须含数值型 `exp`，缺失即 `401/1007`；§3.7 第 4 条明确生产环境必须显式配置 `ALLOWED_ORIGINS`、禁止通配符 `*`；§五新增第 20 条要求生产环境显式配置 `TRUST_PROXY_HOPS`；`env.js` 增加生产环境 fail-fast 校验。 |
| 2026-12-18 | v1.17 | 按 L3-BPC-REVIEW-005 §九完成三项加固：①§2.1 新增 `users.token_version`（迁移 015）与 §3.5 `ver` 比对，使改密后已签发 access token 立即失效；②§3.5 增加 `iss`/`aud` 用途隔离；③§3.3 新增账号维度登录失败节流（`LOGIN_ACCOUNT_MAX_FAILURES` / `LOGIN_ACCOUNT_WINDOW_MINUTES`）。中间件因此由纯签名校验改为「签名校验 + 一次主键查询」，`authenticate` 需注入 `loadAuthState`。 |
