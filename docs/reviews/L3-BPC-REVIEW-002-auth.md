# L3-BPC-REVIEW-002 认证模块重新评审（httpOnly Cookie 架构）

## 一、评审元信息

| 项目 | 内容 |
| --- | --- |
| 评审编号 | L3-BPC-REVIEW-002 |
| 与 L3-BPC-REVIEW-001 的关系 | **本报告取代 L3-BPC-REVIEW-001 的结论**；L3-BPC-REVIEW-001 原文保留，作为历史记录，不再作为当前合入依据 |
| 评审对象 | 注册、登录、access token 鉴权、refresh token 轮换与重用检测、登出、Origin 校验、前端登录态（内存 access token + httpOnly 会话 Cookie） |
| 关联需求 | `docs/requirements/L3-BPC-REQ-001-用户注册.md`，v1.10（`docs/requirements/L3-BPC-REQ-001-用户注册.md:81-82`） |
| 关联规格 | `docs/specs/L3-BPC-SPEC-001-用户注册.md`，正文 v1.9、变更记录 v1.10（版本不一致见 P2-1） |
| 评审日期 | 2026-12-13 |
| 评审角色 | reviewer |
| 评审方式 | **静态审查 + 实际执行测试与构建**（WSL2 Ubuntu / node v22.24.0；真实 MySQL） |
| 路径说明 | 相对路径均相对于 `c:\Users\Administrator\Documents\BPC_001` |
| 编号说明 | 规格测试要点实际编号为 **T-1～T-34**（`docs/specs/L3-BPC-SPEC-001-用户注册.md:263-299`），本报告按实际编号逐条映射 |

## 二、评审范围与执行证据

### 2.1 已完整阅读

1. `server/src/` 全部 20 个文件：`app.js`、`server.js`、`container.js`、`routes/auth.routes.js`、`controllers/auth.controller.js`、`services/auth.service.js`、`repositories/user.repository.js`、`repositories/refresh-token.repository.js`、`middlewares/authenticate.js`、`middlewares/error-handler.js`、`middlewares/validate.js`、`middlewares/origin-check.js`、`schemas/auth.schema.js`、`config/env.js`、`utils/errors.js`、`utils/token.js`、`utils/password.js`、`utils/logger.js`、`utils/refresh-cookie.js`、`db/pool.js`。
2. `server/migrations/` 6 个文件（001/002/003 及三个 down 脚本）。
3. `server/tests/` 9 个测试文件（含 `tests/integration/`）。
4. `client/src/` 12 个文件（api / stores / utils / router / views / main.ts / App.vue）。
5. `client/tests/` 4 个 spec + `setup.ts`，`client/vitest.config.ts`、`client/vite.config.ts`。
6. 辅助文件：`.gitignore`、`server/.env.example`、`server/package.json`、`client/package.json`、L3-BPC-REQ-001、L3-BPC-SPEC-001。
7. 检索项：`process.env`、`console.log`、`SELECT *`、`localStorage` / `sessionStorage` / `token-storage`。

### 2.2 实际执行结果（本次真实输出）

| 命令 | 结果 |
| --- | --- |
| `server: npm test` | **36 个用例：35 通过、0 失败、1 跳过**（跳过的是 `refresh.concurrency.test.js`，见 P1-3），耗时 2.6s |
| `server: npm run test:db` | **11 个用例：11 通过、0 失败**，耗时 15.8s（真实 MySQL） |
| `server: RUN_DB_TESTS=1 node --env-file=.env --test tests/refresh.concurrency.test.js` | **1 通过**，耗时 7.8s（手工执行，原因见 P1-3） |
| `client: npm test` | **4 个测试文件全部失败**：3 个文件因 `@/utils/token-storage` 无法解析而收集失败，1 个断言失败（期望 localStorage 有 token），耗时 84.9s |
| `client: npm run build` | **通过**：`vue-tsc --noEmit` 无错误，vite 产物 298.29 kB，耗时 34.65s |

> 说明：本次未启动 3000 端口服务（该端口已被占用），且不需要——`server/tests/integration/auth.http.test.js:49` 使用 `app.listen(0)` 随机端口启动。

## 三、总体结论

**不通过。**

| 级别 | 数量 | 说明 |
| --- | ---: | --- |
| P0 | 0 | L3-BPC-REVIEW-001 的 P0-1（重用检测与签发竞态）已由「用户行锁 + 单事务内消费/吊销/签发」修复，并用真实 MySQL 并发用例验证 |
| P1 | 3 | 并发（多标签页）刷新触发全量吊销、前端测试 4/4 不可运行、唯一覆盖 P0 竞态的用例不在任何 npm 脚本执行路径 |
| P2 | 8 | 文档版本不同步、环境变量模板缺项、bcrypt 72 字节边界、部分 T 项无自动化用例等 |

依据 `.trae/rules/project_rules.md:99-103`（存在未闭环 P1 禁止标记完成）与通用门槛第 5 项 `.trae/rules/project_rules.md:85`（测试必须通过），本轮不具备合入条件。

## 四、用户指定的 15 条重点逐项结论

| # | 评审重点 | 结论 | 关键证据 |
| --- | --- | --- | --- |
| 1 | `.env` 是否在 `.gitignore`、密钥误提交风险 | **通过（跟踪状态未验证）** | `.gitignore:4-6` 忽略 `.env` 与 `.env.*`、放行 `.env.example`；本机无 Git 仓库（`git` 报 `not a git repository`），无法核实历史跟踪状态，标为未验证 |
| 2 | 日志脱敏是否覆盖 password 与 token | **通过（配置层）** | `server/src/utils/logger.js:8-23` 覆盖 `req.body.password`、`req.body.refreshToken`、`req.headers.authorization`、`req.headers.cookie`、`token`、`accessToken`、`refreshToken`、`authorization`；但无「断言日志输出为 `[REDACTED]`」的自动化用例，运行时行为未验证 |
| 3 | JWT 验签显式 `algorithms: ['HS256']`，含 None/NONE/nOnE | **通过** | `server/src/middlewares/authenticate.js:15`；签名端固定 HS256 `server/src/utils/token.js:6-10`；用例 `server/tests/authenticate.test.js:62-101`（HS512、none、None/NONE/nOnE 全部 401/1007） |
| 4 | JWT_EXPIRES_IN=900 与 refresh 有效期的窗口是否合理 | **通过** | `server/src/config/env.js:29-30`（900 秒 / 1 天）；`server/.env.example:26-29`；会话 Cookie 不设 Max-Age `server/src/utils/refresh-cookie.js:6-12`，服务端 1 天上限先到者生效，与 L3-BPC-SPEC-001 §3.3 一致 |
| 5 | SQL 是否全部参数化 | **通过** | `server/src/repositories/user.repository.js:7-60`、`refresh-token.repository.js:7-83` 全部 `execute(sql, params)`；全量检索无字符串拼接 SQL、无 `SELECT *` |
| 6 | 限流是否单 IP 生效、能否被 X-Forwarded-For 绕过 | **通过（生产需配跳数）** | `server/src/app.js:15-17` 仅在 `TRUST_PROXY_HOPS>0` 时设置 trust proxy，默认 0 即不信任 XFF（伪造无效）；`server/src/config/env.js:18` 限制 0–10；`server/tests/integration/auth.http.test.js:293-307` 实测 10 次后 429/1003。部署 Nginx 时必须设 1，否则退化为共享限流（`server/.env.example:21-22` 已注明） |
| 7 | refresh token 只存摘要、重用吊销粒度 | **通过** | 生成 32 字节随机值 `server/src/utils/token.js:14-16`，仅存 SHA-256 `:18-20`；库字段 `CHAR(64)` 唯一索引 `server/migrations/002_create_refresh_tokens.sql:7,12`；重用即 `revokeAllByUserId` `server/src/services/auth.service.js:102-114`，与 L3-BPC-SPEC-001 §3.4.3 一致 |
| 8 | `ER_DUP_ENTRY` → 409/1002 是否覆盖并发 | **部分通过** | 转换逻辑 `server/src/services/auth.service.js:60-65`；最终裁决依赖唯一索引 `server/migrations/001_create_users.sql:11`。但**无并发注册用例**（T-6 未覆盖），现有用例为单线程 fake `server/tests/auth.service.test.js:47-67`（见 P2-4） |
| 9 | 邮箱 trim + 小写前后端一致 | **通过** | 后端 schema `server/src/schemas/auth.schema.js:5-10` + 服务层再规范化 `server/src/services/auth.service.js:54,69`；前端 `client/src/views/LoginView.vue:36`、`client/src/views/RegisterView.vue:54` 均 `trim().toLowerCase()`，长度上限 320 与后端一致 |
| 10 | bcrypt cost 12 与 VARCHAR(100) 是否匹配 | **通过** | `server/src/utils/password.js:4-8` 固定 cost 12，bcrypt 输出 60 字符 < `VARCHAR(100)`（`server/migrations/001_create_users.sql:7`）；用例 `server/tests/auth.service.test.js:42-44` 实测可验证 |
| 11 | `{ code, message, data }` 是否全接口一致 | **通过** | 成功 `server/src/controllers/auth.controller.js:23,34,45,55-63,74`；错误 `server/src/middlewares/error-handler.js:14-33`；限流 `server/src/app.js:49-54`、`server/src/routes/auth.routes.js:19-24`；404 `error-handler.js:9-11`；`/health` `server/src/app.js:38-40` |
| 12 | 前端 401 单飞刷新是否存在竞态 | **同页通过，跨页未解决** | 单飞实现 `client/src/api/http.ts:67-96`（共享 `refreshPromise`）；重放 `:105-121`；但跨标签页无协调，且服务端会把并发刷新判定为重用并全量吊销，见 P1-1 |
| 13 | 分层是否清晰、controller 是否只做响应封装 | **通过** | 组合根 `server/src/container.js:18-29`；controller 仅取参/Cookie 与响应 `server/src/controllers/auth.controller.js:1-78`；service 抛 `DomainError` 不带状态码 `server/src/services/auth.service.js:48-50`，状态码由 `server/src/utils/errors.js:33-38` + `error-handler.js:21-25` 映射；repositories 仅 SQL。未发现反向依赖或循环依赖 |
| 14 | 命名、错误码、注释是否符合项目规则 | **基本通过** | 错误码集中 `server/src/utils/errors.js:1-11`；分层路径与 `.trae/rules/backend.md:7-27` 一致。个别问题见 P2-5 |
| 15 | 测试覆盖是否对应 T-1～T-34 | **不满足** | 覆盖 18 项 / 部分覆盖 5 项 / 未覆盖 11 项，详见第七章；前端 T-26～T-30 目前**零有效证据** |

## 五、Cookie 架构专项核查（新增必查项）

| 检查项 | 结论 | 证据 |
| --- | --- | --- |
| `HttpOnly` / `SameSite=Strict` / `Path=/api/auth` / 生产 `Secure` | 通过 | `server/src/utils/refresh-cookie.js:7-12`；断言 `server/tests/integration/auth.http.test.js:151-154`（生产 `Secure` 未实测，见 8.1） |
| 会话 Cookie（无 `Max-Age`/`Expires`） | 通过 | `refresh-cookie.js:6-12`（不设 maxAge）；断言 `auth.http.test.js:155-156` |
| 登出清除 Cookie（`Max-Age=0`） | 通过 | `refresh-cookie.js:24-26`；断言 `auth.http.test.js:263-267,290` |
| refresh / logout 仅凭 Cookie、忽略请求体 | 通过 | `server/src/controllers/auth.controller.js:42,71` 只读 Cookie；`server/src/schemas/auth.schema.js` 无 refresh 入参；`auth.http.test.js:218,257` 未传 body 成功 |
| Origin 校验（CSRF 纵深） | 通过 | `server/src/middlewares/origin-check.js:5-28`、`server/src/app.js:58`；单测 `server/tests/origin-check.test.js:26-58`；整链路仅测 login（`auth.http.test.js:178-189`），refresh/logout 未测（T-32 部分覆盖） |
| access token 仅内存、不落浏览器存储 | 通过 | `client/src/utils/access-token.ts:1-14`；全量检索 `client/src` 无 `localStorage`/`sessionStorage`/`token-storage` |
| 刷新页面保持登录（bootstrap 时序） | 通过（无测试） | `client/src/main.ts:25-31` 先 `bootstrap()` 再 `app.use(router)`；`client/src/stores/auth.ts:34-42`；`client/src/api/http.ts:58-65` |
| 登出幂等语义（`deleted` 而非 `revoked`） | 通过 | `server/src/services/auth.service.js:144-151`；用例 `server/tests/auth.login-refresh.test.js:231-243`、`auth.http.test.js:284-290` |
| 关闭浏览器即失效（T-31） | 设计满足、无测试 | 会话 Cookie 无 `Max-Age`；无自动化用例 |
| 多标签页共享登录态 | **不成立** | 见 P1-1 |

## 六、问题清单

### P1-1 并发（多标签页）刷新被判定为 reuse，合法会话被全量吊销

- **级别**：P1（可用性 + 规格自相矛盾；非安全绕过）
- **依据**：L3-BPC-SPEC-001 §3.4.3 要求旧 token 重复使用即吊销该用户全部有效 token（`docs/specs/L3-BPC-SPEC-001-用户注册.md:143-146`）；但 §4.3 第 7 条同时声明「同一浏览器多标签页共享登录态」（`docs/specs/L3-BPC-SPEC-001-用户注册.md:236`）。
- **证据**：
  1. 刷新流程在事务内先锁 `users` 行，再 `FOR UPDATE` 重读 token：`server/src/services/auth.service.js:88-98`；
  2. 读到 `revokedAt` 即执行 `revokeAllByUserId` 并返回 `reused`：`server/src/services/auth.service.js:102-105`；消费失败同样全量吊销：`:111-114`；
  3. 全量吊销的 SQL 为 `UPDATE ... WHERE user_id = ? AND revoked_at IS NULL`：`server/src/repositories/refresh-token.repository.js:78-83`；
  4. 自动化用例已把该行为固化为「预期」：`server/tests/refresh.concurrency.test.js:27-34`（一个 200、一个 401/1006，且**胜出的新 token 再刷新也返回 1006**），本次手工执行通过；
  5. 前端每个页面加载都会静默刷新：`client/src/main.ts:26-31` → `client/src/stores/auth.ts:34-42`；单飞只在同一页内生效：`client/src/api/http.ts:67-96`，跨标签页无协调（检索 `client/src` 无 BroadcastChannel / 共享锁）。
- **影响**：浏览器同时恢复两个标签页时，两个页面几乎同时携带同一 Cookie 调 `POST /api/auth/refresh`。后到者命中 reuse 分支，吊销包括先到者刚签发的新 token 在内的全部记录，两个标签页都会收到「登录已过期，请重新登录」。这与 SPEC §4.3.7「多标签页共享登录态」直接冲突。
- **说明**：这不是本轮新增代码缺陷，而是旧架构遗留语义在新 Cookie 架构下被放大（多标签同时 bootstrap 变得常见）。是否接受该取舍、或改成宽限期/跨标签单飞，属于安全语义决策，**须由 architect 裁决并同步修订 L3-BPC-SPEC-001，评审侧不擅自改写规格**。
- **可选修复方向**（择一，需规格确认）：
  1. 前端跨标签单飞（`BroadcastChannel` 或 `navigator.locks`）后再发刷新；
  2. 服务端为「同一 token 在极短窗口内的并发刷新」定义幂等语义（返回同一新 token 或明确失败但不吊销），同时保留真正的重用检测；
  3. 明确在 SPEC 中写明「并发刷新会导致重新登录」，并让前端文案与 T-28/T-31 用例与该语义对齐。
- **必须补充的验证**：两个独立浏览器上下文（或两个 Node 请求）在同一毫秒级窗口并发刷新后，断言最终可继续使用会话（方案 1/2）或断言两个页面均被跳转登录（方案 3），并保证与规格一致。

### P1-2 前端测试 4/4 不可运行，T-26～T-30 无有效自动化证据

- **级别**：P1（交付门槛「测试通过」不满足；前端登录态无回归保护）
- **依据**：`.trae/rules/project_rules.md:85`（测试通过、关键分支有断言）、`:95`（前端需交付边界状态处理）。
- **证据**（本次实跑 `client: npm test` 输出）：
  1. `client/tests/auth-http.spec.ts:15` 仍从 `@/utils/token-storage` 导入 `getAccessToken/getRefreshToken/setTokens`，该模块已不存在（源码已改为 `client/src/utils/access-token.ts`），文件收集失败；
  2. `client/tests/profile-view.spec.ts:22` 同样导入 `@/utils/token-storage`，文件收集失败；
  3. `client/tests/router-guard.spec.ts:4` 同样导入，文件收集失败；
  4. `client/tests/login-view.spec.ts:73-74` 断言 `localStorage` 中存在 access/refresh token，与「access token 仅内存」冲突，实际失败（`expected null to be 'access-token'`）；
  5. 用例内的契约也已过期：`login-view.spec.ts:25-34` 的 session 仍含 `refreshToken`/`refreshTokenExpiresIn`，`profile-view.spec.ts:76` 仍断言 `logoutApi` 收到 `{ refreshToken }`，与 `client/src/api/auth.ts:31-33`（无入参）不符。
- **影响**：T-26、T-27、T-28、T-29、T-30 五项没有任何可执行断言；同时 `npm test` 全红，任何一次合入都无法通过项目门槛第 5 条。
- **修复建议**：按当前架构重写四个 spec（内存 token + Cookie 契约），并补充：刷新页面 bootstrap 恢复、并发 401 单飞、刷新失败清理与跳转、登出无请求体且清空内存、Cookie 不可读（`document.cookie` 断言）。实现侧改动不需要同步改规格。

### P1-3 唯一覆盖 P0 竞态修复的 MySQL 用例不在任何 npm 脚本执行路径

- **级别**：P1（关键安全回归无门槛保护）
- **证据**：
  1. `server/tests/refresh.concurrency.test.js:4-8` 以 `RUN_DB_TESTS === '1'` 作为开关，否则 `skip`；
  2. `server/package.json:13` 的 `test` 为 `node --test "tests/*.test.js"`，不设置 `RUN_DB_TESTS`，也不加载 `.env`，因此该用例**始终被跳过**（本次 `npm test` 输出 `# SKIP`）；
  3. `server/package.json:14` 的 `test:db` 为 `node --env-file=.env --test "tests/integration/*.test.js"`，而该用例位于 `tests/` 而非 `tests/integration/`，**glob 不匹配**；
  4. 本次手工执行 `RUN_DB_TESTS=1 node --env-file=.env --test tests/refresh.concurrency.test.js` 才通过（1/1）。
- **影响**：L3-BPC-REVIEW-001 的 P0-1 修复缺少可复现的常态化验证；一旦锁顺序或事务边界被改坏，现有两条脚本都不会报警。
- **修复建议**：把该用例移入 `tests/integration/`（或新增 `test:db:concurrency` 脚本并纳入 `test:db`），保持 `RUN_DB_TESTS` 之外仍有默认跳过能力时，至少在文档与脚本中给出唯一入口。

### P2-1 SPEC 状态行版本号与变更记录不一致

- `docs/specs/L3-BPC-SPEC-001-用户注册.md:4` 状态行写「v1.9 改为 httpOnly Cookie + 登出即删除，待复评」，而变更记录已到 **v1.10**（`docs/specs/L3-BPC-SPEC-001-用户注册.md:317`）。文档链路要求规格与实现冲突时以规格为准并同步修订（`.trae/rules/project_rules.md:29-30`），请 architect 统一版本号与状态。

### P2-2 `.env.example` 缺少跨域部署必需项

- `server/src/config/env.js:19-27` 定义 `ALLOWED_ORIGINS`（默认仅 localhost:5173/127.0.0.1:5173）、`:31` 定义 `TOKEN_CLEANUP_INTERVAL_MINUTES`，但 `server/.env.example:1-29` 未列出这两项。跨站部署时若不显式配置 `ALLOWED_ORIGINS`，`/api/auth` 写请求会 403/1008，而模板没有任何提示，与 `.trae/rules/deployment.md:51-55`（模板需标注每项用途）不符。

### P2-3 bcrypt 72 字节截断未被约束，登录与注册密码长度规则不一致

- `server/src/utils/password.js:4-8` 使用 bcrypt，输入超过 72 字节会被静默截断；注册允许 8–64 **字符**（`server/src/schemas/auth.schema.js:15-19`），多字节密码（如 64 个汉字 = 192 字节）在第 72 字节后不再参与校验；登录侧上限又是 128 字符（`server/src/schemas/auth.schema.js:26-29`），与注册规则不一致。建议按字节限制（≤72）或统一提示，并让两侧规则一致。

### P2-4 T-6（并发注册）与 T-7（注册限流）无自动化用例

- 实现存在：`server/src/routes/auth.routes.js:28-31`（注册 10 次/小时）、`server/src/services/auth.service.js:60-65` + `server/migrations/001_create_users.sql:11`（唯一索引裁决）。但 `server/tests/integration/auth.http.test.js:293-307` 只验证了登录限流，注册限流与并发注册均无用例。建议补两条：并发提交同一邮箱（1×201 + 1×409）、注册 10 次后第 11 次 429/1003。

### P2-5 未知路由复用错误码 1004

- `server/src/middlewares/error-handler.js:9-11` 用 `ERROR_CODES.NOT_FOUND`（1004）返回「接口不存在」，而 1004 在 `docs/specs/L3-BPC-SPEC-001-用户注册.md:166` 的语义是「用户不存在」。语义重叠不影响安全，但会让前端按 code 分支时混淆，建议为接口不存在分配独立 code 或在规格中明确复用。

### P2-6 含 access token 的响应未声明不可缓存

- `server/src/controllers/auth.controller.js:23,34,45` 的响应体包含 access token，但未设置 `Cache-Control: no-store`。当前依赖浏览器/代理默认行为，建议显式声明，避免中间层缓存令牌。

### P2-7 `/refresh`、`/logout` 无独立限流

- `server/src/routes/auth.routes.js:40,42` 未挂载限流，仅受全局 100 次/分钟约束（`server/src/app.js:42-56`）。随机 256 位 token 无法被暴力枚举，风险可控；但无效 Cookie 的刷新会持续打库，建议评估是否加独立更严格限流（如 60 次/分钟/IP）。

### P2-8 测试代码局部瑕疵

- `server/tests/auth.service.test.js:7` 单行包含函数声明与语句（`function createFakeRepository() {  const users = new Map();`），可读性差；
- `server/tests/integration/auth.http.test.js:7` 在进程级改写 `process.env.TRUST_PROXY_HOPS` 且不恢复，当前只影响该文件内用例，但与其他集成测试合并运行时会相互影响，建议在 `before` 保存原值、`after` 还原。

## 七、L3-BPC-SPEC-001 测试要点覆盖映射（T-1～T-34）

| 编号 | 状态 | 证据 |
| --- | --- | --- |
| T-1 | 覆盖 | `server/tests/auth.service.test.js:29-45`、`server/tests/integration/auth.http.test.js:82-98` |
| T-2 | 覆盖 | `server/tests/auth.schema.test.js:12-17`、`auth.http.test.js:119-128` |
| T-3 | 覆盖 | `server/tests/auth.schema.test.js:19-35` |
| T-4 | 覆盖 | `server/tests/auth.schema.test.js:37-43` |
| T-5 | 覆盖 | `server/tests/auth.service.test.js:47-67`、`auth.http.test.js:100-117` |
| T-6 | **未覆盖** | 无并发注册用例（见 P2-4） |
| T-7 | **未覆盖** | 注册限流无用例；登录限流有：`auth.http.test.js:293-307` |
| T-8 | **未覆盖** | 仅有脱敏配置 `server/src/utils/logger.js:8-23`，无日志输出断言 |
| T-9 | **未覆盖** | 前端用例已失效（P1-2） |
| T-10 | **未覆盖** | 实现 `client/src/views/RegisterView.vue:57-61`，无用例 |
| T-11 | 覆盖 | `server/tests/token.test.js:9-22` |
| T-12 | **未覆盖** | 实现 `server/src/config/env.js:34-41`，无启动失败用例 |
| T-13 | 覆盖 | `auth.http.test.js:130-176`、`server/tests/auth.login-refresh.test.js:111-129` |
| T-14 | 覆盖 | `auth.http.test.js:158-175`（消息一致）、`auth.login-refresh.test.js:131-148` |
| T-15 | 覆盖 | `auth.http.test.js:214-228`、`auth.login-refresh.test.js:150-161` |
| T-16 | 覆盖 | `auth.http.test.js:230-241`、`auth.login-refresh.test.js:163-178` |
| T-17 | 覆盖 | `auth.http.test.js:244-250`、`auth.login-refresh.test.js:180-194` |
| T-18 | 覆盖 | `auth.http.test.js:293-307` |
| T-19 | 覆盖 | `auth.http.test.js:191-212` |
| T-20 | 覆盖 | `server/tests/authenticate.test.js:33-60` |
| T-21 | 覆盖 | `server/tests/authenticate.test.js:62-101` |
| T-22 | 部分 | 仅服务层 404：`auth.login-refresh.test.js:196-212`；HTTP 404/1004 无用例 |
| T-23 | 覆盖 | `auth.http.test.js:252-282` |
| T-24 | 部分 | 无 Cookie 登出 200 已测（`auth.http.test.js:284-290`、`auth.login-refresh.test.js:231-243`）；「不影响其他 token」未断言 |
| T-25 | 覆盖 | `auth.http.test.js:244-250` |
| T-26 | **未覆盖** | 前端用例失效（P1-2） |
| T-27 | **未覆盖** | 同上 |
| T-28 | **未覆盖** | 同上 |
| T-29 | **未覆盖** | 同上 |
| T-30 | **未覆盖** | 同上 |
| T-31 | 部分 | 仅断言 Cookie 无 `Max-Age`（`auth.http.test.js:155-156`），无关闭浏览器场景 |
| T-32 | 部分 | 仅 login 跨站用例（`auth.http.test.js:178-189`）；refresh/logout 未测；中间件单测 `origin-check.test.js:50-58` |
| T-33 | 部分 | dev 属性已断言（`auth.http.test.js:151-156`）；生产 `Secure` 未验证 |
| T-34 | 覆盖 | `auth.http.test.js:96,146,224` |

统计：**覆盖 18 / 部分 5 / 未覆盖 11**。

## 八、未验证项（不猜测）

1. **生产环境 `Secure` 属性**：`server/src/utils/refresh-cookie.js:10` 依 `NODE_ENV=production` 生效，本次未以生产环境启动，未实测。
2. **`.env` 是否曾被提交**：当前目录不是 Git 仓库（`git` 报 `not a git repository`），无法核实跟踪状态；`.gitignore:4-6` 已正确忽略。
3. **日志实际脱敏输出**：现有用例未捕获 pino 输出，`[REDACTED]` 仅从配置推断。
4. **真实 Nginx 反向代理拓扑下的限流与 Origin 判定**：未搭建代理环境，`TRUST_PROXY_HOPS=1` 与 `host` 透传未实测（代码层面已按跳数配置，`server/src/app.js:15-17`）。
5. **浏览器端跨标签页并发刷新**：未做浏览器双标签实验，P1-1 的时序结论基于服务层并发用例（`refresh.concurrency.test.js`）+ 前端每个页面都会 bootstrap 的代码路径推导。

## 九、正向结论（已核对无问题）

1. L3-BPC-REVIEW-001 的 P0-1 已闭环：`server/src/services/auth.service.js:88-123` 在单事务内完成「锁用户行 → `FOR UPDATE` 重读 → 消费 → 全量吊销/签发」，`server/src/db/pool.js:18-32` 提供事务边界，repository 支持传入连接（`refresh-token.repository.js:3-5`、`user.repository.js:3-5`），并有真实 MySQL 并发用例验证（本次手工执行通过）。
2. 登出与 access token 解耦：`server/src/routes/auth.routes.js:42` 不再挂 `authenticate`，仅凭 Cookie 物理删除（`server/src/services/auth.service.js:144-151`），解决了 L3-BPC-REVIEW-001 的 P1-1。
3. 分层已修正：controller 不再直接 import repository（`server/src/controllers/auth.controller.js:1-6`），组合根独立（`server/src/container.js`），service 只抛 `DomainError`（`server/src/services/auth.service.js:48-50`），HTTP 状态码集中映射（`server/src/utils/errors.js:33-38`、`server/src/middlewares/error-handler.js:21-25`），解决了 L3-BPC-REVIEW-001 的 P1-4。
4. 限流口径已配置化（`server/src/config/env.js:18`、`server/src/app.js:15-17`），日志脱敏已补齐 token 类字段（`server/src/utils/logger.js:8-23`），解决了 L3-BPC-REVIEW-001 的 P1-2、P1-3。
5. 重放失败不再误清会话：`client/src/api/http.ts:112-121`（刷新失败才清理，重放失败走普通错误分支），解决了 L3-BPC-REVIEW-001 的 P1-6。
6. 鉴权输入更严格：`server/src/middlewares/authenticate.js:6-25`（严格两段式、`sub` 正整数、`email` 必填）与算法白名单，均有单测。
7. 迁移与回滚齐备：`server/migrations/001-003` 与三个 `.down.sql` 均存在，`updated_at` 已补（`003_add_refresh_tokens_updated_at.sql:1-3`）。

## 十、复核条件

1. **P1-1 由 architect 裁决**并同步 L3-BPC-SPEC-001（宽限期 / 跨标签单飞 / 明确接受该取舍三选一），实现与用例与规格一致后方可闭环。
2. **P1-2 重写 `client/tests/` 四个 spec**，`client: npm test` 全绿且覆盖 T-26～T-30 与 Cookie 不可读断言。
3. **P1-3 将 MySQL 并发用例接入可执行脚本**，并在交付说明中给出唯一复现命令。
4. P2-1～P2-8 建议同批处理；其中 P2-1（规格版本）与 P2-2（环境变量模板）涉及文档与部署，需 architect / 交付侧确认。

在上述 P1 闭环并重新验证前，本报告结论维持 **不通过**。
