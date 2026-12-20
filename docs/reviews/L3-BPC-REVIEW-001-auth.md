# L3-BPC-REVIEW-001 认证模块完整静态代码评审

## 一、评审元信息

| 项目 | 内容 |
| --- | --- |
| 评审编号 | L3-BPC-REVIEW-001 |
| 评审对象 | 用户注册、登录、access token 鉴权、refresh token 轮换与重用检测、登出、前端登录态 |
| 关联需求 | `docs/requirements/L3-BPC-REQ-001-用户注册.md`，v1.5 |
| 关联规格 | `docs/specs/L3-BPC-SPEC-001-用户注册.md`，v1.5；文首状态为“已评审”（第 3-5 行） |
| 评审日期 | 2026-12-13 |
| 评审角色 | reviewer |
| 评审方式 | **静态审查；未执行测试、构建或浏览器操作；评审环境无可用 `git` 命令，Git 核验未完成** |
| 评审依据 | `.trae/rules/project_rules.md`、`backend.md`、`frontend.md`、`database.md`、`security.md`、`deployment.md`，以及 L3-BPC-REQ-001、L3-BPC-SPEC-001 |
| 路径说明 | 本报告中的相对路径均相对于 `c:\Users\Administrator\Documents\BPC_001` |

> 编号说明：用户要求中的 T-01～T-30，在 L3-BPC-SPEC-001 第六章实际写作 **T-1～T-30**（`docs/specs/L3-BPC-SPEC-001-用户注册.md:236-268`）。本报告用“T-01（规格 T-1）”形式逐条对应，不遗漏也不虚构其他编号。

## 二、评审范围与交付证据

### 2.1 已完整阅读的范围

1. `server/src/` 全部 17 个源码文件：
   - `app.js`、`server.js`；
   - `routes/auth.routes.js`；
   - `controllers/auth.controller.js`；
   - `services/auth.service.js`；
   - `repositories/user.repository.js`、`repositories/refresh-token.repository.js`；
   - `middlewares/authenticate.js`、`error-handler.js`、`validate.js`；
   - `schemas/auth.schema.js`；
   - `config/env.js`；
   - `utils/errors.js`、`token.js`、`password.js`、`logger.js`；
   - `db/pool.js`。
2. `server/migrations/001_create_users.sql`、`002_create_refresh_tokens.sql` 全量。
3. `server/tests/` 全部 5 个测试文件，共静态识别 28 个 `test()`：
   - `auth.schema.test.js`（8 个）；
   - `token.test.js`（3 个）；
   - `authenticate.test.js`（5 个）；
   - `auth.service.test.js`（3 个）；
   - `auth.login-refresh.test.js`（9 个）。
4. `client/src/` 指定范围全量：`api/http.ts`、`api/auth.ts`、`stores/auth.ts`、`utils/token-storage.ts`、`router/index.ts`、`views/LoginView.vue`、`RegisterView.vue`、`ProfileView.vue`、`main.ts`；辅助阅读了 `App.vue`、`env.d.ts`。
5. `docs/specs/L3-BPC-SPEC-001-用户注册.md` 与 `docs/requirements/L3-BPC-REQ-001-用户注册.md` 全量。
6. 安全核查辅助文件：`.gitignore`、`server/.env.example`、`server/.env`（只确认敏感项存在，报告不复制敏感值）、`server/package.json`、`client/package.json`、`client/vite.config.ts`。
7. 对 `server/src`、`client/src` 做了调试残留、直接 `process.env`、SQL 调用、日志调用、代理/keyGenerator、axios 调用与 import 方向检索。

### 2.2 证据限制

- 规格、代码和测试文件均存在，满足静态评审的基本输入条件。
- 未发现独立、可复现的 test-writer 原始执行日志，也未发现可与本次工作区状态绑定的开发自测原始输出。因此，本报告不把任何历史“通过”描述当成本次动态验证结果。
- 评审环境未提供可用的 `git` 可执行文件（命令返回 `git is not recognized`），无法确认 `server/.env` 是否已被跟踪或是否进入历史提交；相关项明确标为“未验证”。
- 无本次改动的 Git diff，故“diff 未触碰禁区”不能作通过结论；本次评审自身只写入本报告。

## 三、总体结论

**不通过。**

| 级别 | 数量 | 结论 |
| --- | ---: | --- |
| P0 | 1 | refresh token 重用检测的全量吊销与新 token 签发存在竞态，可能在检测到重用后仍留下有效新会话，禁止合入 |
| P1 | 6 | 自动刷新后登出可能吊销旧 token 而非当前 token、重放失败误清会话、代理下限流口径缺陷、token 日志脱敏缺失、分层越界、关键测试证据不足 |
| P2 | 6 | 迁移字段与回滚、前端邮箱规则、刷新失败副作用、文档范围残留、鉴权输入严格性等问题 |
| 合计 | 13 | P0/P1 修复并重新评审前，不得标记完成 |

未验证项不计入上述问题数量。特别是：**目前没有证据证明 `.env` 已提交，不能仅凭本地存在 `.env` 就判定密钥泄露；但如果 Git 核查发现其被跟踪，应立即升级为 P0 并轮换相关密钥。**

## 四、详细问题清单

### P0-1 refresh token 重用检测与全量吊销存在事务竞态

- **严重级别**：P0（安全控制可能失效）。
- **依据**：L3-BPC-SPEC-001 第 3.4 节要求原子消费、并发仅一次成功，旧 token 重用时吊销该用户全部有效 refresh token（`docs/specs/L3-BPC-SPEC-001-用户注册.md:139-143`）；`.trae/rules/database.md:42-48` 要求高并发场景处理事务、回滚与隔离。
- **证据**：
  1. `server/src/services/auth.service.js:78-91` 先按哈希读取并判断状态；
  2. `server/src/services/auth.service.js:93-98` 再独立调用原子消费，消费失败时独立调用 `revokeAllByUserId`；
  3. `server/src/services/auth.service.js:100-105` 随后才查用户并签发新 refresh token；实际插入发生在 `server/src/services/auth.service.js:28-40`；
  4. `server/src/repositories/refresh-token.repository.js:29-36` 的 `consume`、`server/src/repositories/refresh-token.repository.js:45-49` 的 `revokeAllByUserId`、`server/src/repositories/refresh-token.repository.js:3-8` 的 `create` 分别使用连接池独立执行，没有共同事务或用户级串行化。
- **可推导的交错时序**：请求 A、B 都先读到旧 token 有效；A 消费成功；B 消费失败并执行全量吊销；若 B 的全量吊销先于 A 插入新 token，则 B 的 UPDATE 看不到尚未插入的新记录；之后 A 插入并返回一个仍有效的新 token。若持有旧 token 的攻击者是 A，则系统虽检测到重用，攻击者获得的新会话仍可能存活。相反交错顺序又可能把正常新会话一并吊销，造成可用性问题。
- **影响**：重用检测这一防泄露控制不能保证闭环；并发刷新结果依赖 SQL 执行时序。现有原子 UPDATE 只能保证“旧 token 仅一个请求消费成功”，不能保证“检测到重用后不再留下新会话”。
- **修复建议**：在 service 层建立明确事务边界，repository 支持传入事务连接；按固定顺序对 user 或会话族记录加锁，使同一用户/会话族的刷新串行化，并在事务内重新检查状态、消费旧 token、处理重用吊销、写入新 token，异常时回滚。若产品希望给正常并发刷新设置宽限期而非全量吊销，必须先由 architect 明确并同步修订 L3-BPC-SPEC-001，不能由实现自行改变安全语义。
- **必须补充的验证**：使用真实 MySQL 和屏障/延迟控制构造两种交错顺序，断言仅一个刷新成功，并断言触发重用处理后不存在仍可刷新成功的会话；仅用当前内存 fake 无法覆盖该竞态。

### P1-1 自动刷新后登出使用旧 refreshToken，且过期 access token 场景不会先刷新

- **严重级别**：P1（核心登出语义在正常使用路径后可失效）。
- **依据**：L3-BPC-SPEC-001 第 4.3 节要求自动刷新、登出吊销当前会话并清理本地状态（`docs/specs/L3-BPC-SPEC-001-用户注册.md:208-214`），T-30 要求服务端 token 被吊销（第 268 行）。
- **证据**：
  1. 自动刷新成功只执行 `setTokens` 更新 localStorage（`client/src/api/http.ts:43-56`），没有同步 Pinia；
  2. Pinia 的 `accessToken`、`refreshToken` 只在 store 创建时从 localStorage 初始化（`client/src/stores/auth.ts:13-17`），登录时才再次赋值（第 19-25 行）；
  3. 登出读取的是 Pinia 中可能已过期的 `refreshToken.value`（`client/src/stores/auth.ts:39-46`）；
  4. 服务端收到已轮换的旧 token 时会因 `record.revokedAt` 直接返回 `revoked: false`，不会吊销当前新 token（`server/src/services/auth.service.js:117-127`）；
  5. `/auth/logout` 被排除在自动刷新之外（`client/src/api/http.ts:59-61`），而后端 logout 必须先通过 access token 鉴权（`server/src/routes/auth.routes.js:42`）。因此 access token 已过期时，登出请求返回 401，前端只在 finally 清理本地状态（`client/src/stores/auth.ts:42-46`）。
- **影响**：用户经历一次自动刷新后点击退出，可能把旧 refresh token 发给服务端，最新 refresh token 仍在服务端保持有效；access token 过期后直接退出也有同类问题。本地“已退出”不等于服务端会话已吊销。
- **修复建议**：以 localStorage 或统一会话管理器作为 token 单一事实来源，登出时读取最新 refresh token，并在自动刷新后同步所有状态；处理登出与在途刷新的竞态。对 access token 过期场景，可在登出前先完成受控刷新再吊销；若改变服务端 logout 鉴权契约，必须先同步修订 L3-BPC-SPEC-001 第 3.6 节。
- **必须补充的验证**：自动刷新成功后登出，断言服务端吊销的是新 token；access token 过期后登出；登出与在途刷新并发；localStorage、Pinia 和路由最终状态一致。

### P1-2 未配置受信代理，文档所述 Nginx 部署下单 IP 限流会变成共享限流

- **严重级别**：P1（生产可用性与安全限流口径不符合规格）。
- **依据**：注册和登录分别要求单 IP 10 次/小时、10 次/15 分钟（`docs/specs/L3-BPC-SPEC-001-用户注册.md:48-50,97-100`）；部署规范明确由 Nginx 反向代理 `/api`（`.trae/rules/deployment.md:43-45`）。
- **证据**：`server/src/app.js:10-50` 创建 Express 应用和全局限流，没有 `app.set('trust proxy', ...)`；`server/src/routes/auth.routes.js:13-25` 的限流工厂没有自定义 `keyGenerator`，第 28-39 行将默认限流用于注册和登录。全量 `server/src` 未检索到 trust proxy、keyGenerator 或 X-Forwarded-For 处理。
- **影响**：直连且 Express 默认不信任代理时，伪造 `X-Forwarded-For` 通常不会改变 `req.ip`，这一点不是绕过漏洞；但在规范所述 Nginx 后，`req.ip` 可能是代理地址，所有用户共享注册/登录/全局限流桶，少量流量即可让其他用户收到 429，也不再是真正的终端单 IP 限制。
- **修复建议**：按实际且受控的代理跳数设置精确 `trust proxy`（例如仅一跳受信 Nginx 时设置为 1），优先保留库的安全默认 IP keyGenerator；不要直接无条件信任客户端 XFF，也不要在未校验代理链路时自行取第一个 XFF 值。代理数量应配置化并校验。
- **必须补充的验证**：分别测试直连伪造 XFF、受信代理后的两个不同客户端 IP、未受信代理注入 XFF，以及 IPv4/IPv6 限流 key；实际 Nginx 拓扑目前未验证。

### P1-3 pino 脱敏仅覆盖密码字段，未覆盖实际 token 字段

- **严重级别**：P1（明确的安全防护配置缺失；未据此断言当前已经发生 token 泄露）。
- **依据**：`.trae/rules/security.md` 禁止日志打印密码和 token；L3-BPC-SPEC-001 安全要点要求密码不出现在日志且字段脱敏（`docs/specs/L3-BPC-SPEC-001-用户注册.md:222-233`）。
- **证据**：`server/src/utils/logger.js:8-11` 的 redact paths 只有 `req.body.password`、`password`、`passwordHash`、`password_hash`，没有 `token`、`refreshToken`、`accessToken`、`req.body.refreshToken`、`req.headers.authorization` 等。实际响应 access token 字段名为 `token`，登录/刷新还返回 `refreshToken`（`server/src/controllers/auth.controller.js:29-42`），刷新/登出请求体也使用 `refreshToken`（`server/src/schemas/auth.schema.js:33-42`）。
- **当前风险边界**：现有请求完成日志只记录 method/path/status/duration（`server/src/app.js:16-29`），业务错误日志只记录 code/status/path（`server/src/middlewares/error-handler.js:16-18`），未发现当前调用点主动记录请求体或 token。因此本项不定为“已发生泄露”的 P0；但集中脱敏配置不符合要求，未来新增对象日志或异常对象携带 token 时缺少兜底。
- **修复建议**：补充实际字段及常见嵌套路径的脱敏规则，至少覆盖 `token`、`refreshToken`、`accessToken`、刷新/登出请求体与 Authorization 头；同时审查是否需要通配嵌套 body 路径。增加日志捕获测试，断言密码、access token、refresh token 及 Bearer 头均输出 `[REDACTED]`，而不是只测试配置对象是否存在。

### P1-4 controller 跨层访问 repositories，service 直接处理 HTTP 状态码

- **严重级别**：P1（分层强制规则违规）。
- **依据**：`.trae/rules/project_rules.md:8-21` 要求相邻层调用、api 不得直接访问 repositories、services 不得处理 HTTP 细节；`.trae/rules/backend.md:28-41` 明确 routes → controllers → services → repositories，且 services 禁止状态码。
- **证据**：
  1. `server/src/controllers/auth.controller.js:1-3` 同时 import service 与两个 repository，第 17-27 行在 controller 内组装整个 service 依赖图，形成 controller → repositories 跨层依赖；
  2. `server/src/services/auth.service.js:43-45,55-59,71-73,107-112` 直接创建携带 401、409、404 等 HTTP 状态码的 `AppError`。
- **影响**：controller 不再是单纯的请求编排与响应格式化，service 与 HTTP 协议耦合；后续替换传输层、复用业务逻辑或独立测试层职责时成本增加。
- **正向结论**：未发现 repositories 反向 import services，也未发现循环依赖；routes → controllers → services → repositories 的主调用链存在，但上述跨层与 HTTP 耦合仍需修复。
- **修复建议**：把依赖组装移到应用最外层组合根，controller 只接收/调用 service；service 抛出无 HTTP 状态码的领域错误，由接口层或统一错误映射转换状态码。若规格需要描述新的组合根或领域错误契约，由 architect 同步修订 L3-BPC-SPEC-001。

### P1-5 关键验收分支缺少有效自动化证据，部分测试-double 会造成假安全感

- **严重级别**：P1（关键并发、限流和前端会话分支缺失）。
- **依据**：`.trae/rules/project_rules.md:80-96` 要求关键分支有断言、test-writer 覆盖规格测试要点；L3-BPC-SPEC-001 T-1～T-30（`docs/specs/L3-BPC-SPEC-001-用户注册.md:236-268`）。
- **证据**：
  1. 当前 28 个用例均为 schema、service、中间件或工具单元测试，没有路由/controller/错误中间件/真实 repository 的 HTTP+MySQL 集成测试；T-6 并发注册、T-7/T-18 限流、T-12 环境启动失败均无对应用例；
  2. `client/package.json:6-10` 没有 test 脚本，客户端范围内没有 test/spec 文件，T-9、T-10、T-26～T-29 没有自动化用例，T-30 也只有后端 service 部分；
  3. `server/tests/auth.login-refresh.test.js:82-87` 将伪哈希定义为 `sha256:${token}`，第 107-110 行又断言库中等于这个含原 token 文本的值。该测试可以验证“调用了所注入的哈希函数”，但不能单独证明“只存不可逆摘要”，若断言设计不严谨会产生假通过；
  4. `server/tests/auth.login-refresh.test.js:164-178` 对过期/不存在只断言 code，未断言 401 和统一 message；`server/tests/auth.service.test.js:29-45` 只匹配 bcrypt 前缀，没有断言 cost 12；
  5. 内存 repository 的检查和修改没有真实数据库锁与事务语义（`server/tests/auth.login-refresh.test.js:24-69`），不能覆盖 P0-1 的交错时序。
- **影响**：实现中的并发、代理、登出状态同步缺陷不能被现有测试阻止；T 映射统计为已覆盖 6 项、部分覆盖 14 项、未覆盖 10 项，详见第七章。
- **修复建议**：增加真实 MySQL 集成测试与 HTTP 契约测试；为前端增加 Vitest 等测试环境，覆盖请求单飞、失败队列、自动刷新后登出、刷新失败、路由与 localStorage；测试-double 应模拟不可逆固定长度摘要，或直接在集成路径使用真实 `hashRefreshToken`。补齐每个预期 HTTP 状态、业务 code、message 和副作用断言，并提供可复现执行结果。

### P1-6 刷新成功后的原请求重放失败被误判为刷新失败

- **严重级别**：P1（短暂业务或网络故障会错误销毁已刷新的有效会话）。
- **依据**：L3-BPC-SPEC-001 第 4.3 节仅在“刷新失败”时要求清空 token 并跳转登录，自动刷新后的原请求重放是独立步骤（`docs/specs/L3-BPC-SPEC-001-用户注册.md:208-214`）。
- **证据**：`client/src/api/http.ts:73-79` 将等待刷新和 `return await http(config)` 原请求重放放在同一个 `try` 内；第 80-89 行的 `catch` 对任何重放异常都执行 `refreshPromise = null`、`clearTokens()`、过期提示和登录页跳转。重放请求的非 401 或网络错误会经第 93-99 行转为 rejected Promise，同样被该 `catch` 捕获。
- **影响**：refresh token 已成功轮换、localStorage 已写入新 token 后，如果原请求因 500、超时或网络中断失败，前端仍会清空新 token 并提示“登录已过期”，把可重试的业务失败错误升级为会话失效。
- **修复建议**：把 `try/catch` 限定在共享刷新过程，成功取得新 token 后在刷新异常处理之外重放原请求，让重放错误走普通 API 错误分支；同时用 `finally` 管理共享 Promise 生命周期，并集中处理真正刷新失败时的清理和通知。
- **必须补充的验证**：覆盖“刷新成功 + 原请求重放 500/网络错误”，断言不错误清理新会话；另覆盖真正刷新 401 才执行清理、单次提示和跳转。

### P2-1 `refresh_tokens` 缺少全局数据库规范要求的 `updated_at`

- **严重级别**：P2。
- **依据**：`.trae/rules/database.md:24-29` 要求每张表都包含 `created_at` 和自动更新的 `updated_at`。
- **证据**：`server/migrations/002_create_refresh_tokens.sql:4-14` 只有 `created_at`，没有 `updated_at`。
- **影响**：表结构不符合统一审计字段约束。L3-BPC-SPEC-001 第 2.3 节也未声明该字段（`docs/specs/L3-BPC-SPEC-001-用户注册.md:32-44`），因此规格与全局规则需要一起校准。
- **修复建议**：若 002 已执行，新增迁移添加 `updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`，不要修改历史迁移；由 architect 同步更新 L3-BPC-SPEC-001 数据模型。

### P2-2 两份迁移均没有可回滚交付物

- **严重级别**：P2。
- **依据**：`.trae/rules/database.md:57-60` 要求迁移脚本必须可回滚。
- **证据**：`server/migrations/001_create_users.sql:1-2`、`002_create_refresh_tokens.sql:1-2` 只有正向执行说明，目录内只有这两份正向 SQL，未见 down 脚本或双向迁移配置。
- **影响**：结构变更失败或版本回退时缺少受控回滚路径。
- **修复建议**：补充受版本管理的 down 脚本或采用支持 up/down 的迁移工具，并注明先回滚 `refresh_tokens` 再回滚 `users`，避免外键依赖导致失败。

### P2-3 前端邮箱输入规则与后端规范化边界不完全一致

- **严重级别**：P2（不会绕过后端唯一性，主要是前后端体验不一致）。
- **依据**：L3-BPC-SPEC-001 要求邮箱 trim、转小写、email、max 320，入库前统一（`docs/specs/L3-BPC-SPEC-001-用户注册.md:17-24,57-60`）。
- **证据**：后端 `server/src/schemas/auth.schema.js:5-10` 完整执行 trim、lowercase、email、max，service 在入库前再次规范化（`server/src/services/auth.service.js:48-53,63-65`）；前端注册只有 required 和 email 类型规则（`client/src/views/RegisterView.vue:18-27`），登录同样只有 required/email（`client/src/views/LoginView.vue:18-24`），均未声明 trim、lowercase、max 320，提交时直接发送原值（`RegisterView.vue:52-54`、`LoginView.vue:34-36`）。
- **影响**：后端能正确保证存储与唯一性，但前后端对带首尾空白、超长或大小写混合邮箱的即时校验体验可能不同。
- **修复建议**：由规格明确前端是“仅提示、后端归一化”还是“提交前同步归一化”，再统一实现；增加前后端同例测试。不要把前端归一化当作安全边界，后端现有规范化必须保留。

### P2-4 单飞刷新失败时，每个等待请求都会重复执行清理、提示和跳转逻辑

- **严重级别**：P2。
- **证据**：`client/src/api/http.ts:41` 的模块级 `refreshPromise` 与第 70-79 行的 `refreshPromise ?? refreshAccessToken()` 能让同一 JS 运行时的并发 401 共用一次刷新；但每个等待者都会进入自己的 catch，并分别执行 `clearTokens()`、`ElMessage.error` 和可能的 `window.location.assign`（第 80-89 行）。
- **影响**：并发失败时可能出现多条相同错误提示和重复清理；跨标签页不共享该 Promise，也不具备跨标签页单飞保证。
- **正向结论**：刷新请求使用独立 `axios.post`（`client/src/api/http.ts:48-52`），不会递归进入当前 `http` 响应拦截器；刷新请求自身 401 会进入 catch 并清理，不存在无限刷新循环。
- **修复建议**：将刷新共享 Promise 的创建、失败清理和通知集中为一个所有者，其他调用只等待同一结果；补充 N 个并发 401 只调用一次刷新、失败只提示一次的测试。若要求跨标签页单飞，需另行设计锁/广播并同步规格。

### P2-5 REQ/SPEC 的 v1.5 范围描述存在自相矛盾的历史残留

- **严重级别**：P2（文档链路与可追溯性）。
- **证据**：
  1. L3-BPC-SPEC-001 范围已包含前端登录态（`docs/specs/L3-BPC-SPEC-001-用户注册.md:7-8`），变更记录 v1.5 也明确实现前端（第 281 行），但第七章仍写“前端登录态管理、登出与登录页面不在本期范围”（第 270-271 行）；
  2. L3-BPC-REQ-001 已有 FR-11 前端登录态（`docs/requirements/L3-BPC-REQ-001-用户注册.md:19-23`），v1.5 变更记录亦明确追加（第 72 行），但 A-3 仍写“前端本期不消费 token，登录态与页面跳转由后续功能承担”（第 57-60 行）。
- **影响**：同一版本对前端是否属于本期范围给出相反结论，影响验收和后续变更依据。
- **修复建议**：由 architect 修订 REQ/SPEC 的待确认项和历史假设，保留变更记录并明确 v1.5 的最终范围；本评审不自行修改规格。

### P2-6 Authorization 与 JWT payload 的严格性不足

- **严重级别**：P2（需要有效签名 token 才能触发主要边界问题，未认定为直接鉴权绕过）。
- **依据**：L3-BPC-SPEC-001 要求格式错误、无效 token 统一返回 401/1007（`docs/specs/L3-BPC-SPEC-001-用户注册.md:145-162`）。
- **证据**：`server/src/middlewares/authenticate.js:6` 使用 `split(' ')` 后只解构前两项，`Bearer <有效token> extra` 的第三段会被忽略；第 14-15 行验签后直接执行 `Number(payload.sub)`，未验证 payload 类型、`sub` 是否为正整数数字字符串、email 是否存在。
- **影响**：带额外段的格式错误头可能被接受；由同一密钥签发但缺少合法 `sub` 的其他 HS256 token 可能进入业务查询并返回 404/500，而不是统一按无效 token 返回 401。
- **修复建议**：严格要求 Authorization 恰好由 scheme 和 token 两段组成；验签后校验 payload 结构与必要声明，不合法时统一 401/1007。补充额外段、缺失/非数字/负数 sub、非对象 payload 测试。

## 五、15 个重点逐项结论

| 序号 | 优先级 | 检查项与明确结论 | 精确证据及关联问题 |
| ---: | --- | --- | --- |
| 1 | P0 | **未验证**：`.env` 忽略规则本身通过；JWT_SECRET/DB 密码是否误提交无法验证 | `.gitignore:4-6` 包含 `.env`、`.env.*` 且仅反向放行 `.env.example`；`server/.env.example:22-27` 是开发示例；`server/.env:6,12` 存在非空敏感值（本报告不复制）。本地存在不等于已泄露，Git 跟踪/历史未验证。若已跟踪，立即按 P0 处理并轮换 |
| 2 | P0 | **问题**：password 字段有部分脱敏，token/refreshToken/accessToken 未覆盖；当前调用点未发现主动 token 日志，故实际定级 P1 | `server/src/utils/logger.js:8-11`；`server/src/controllers/auth.controller.js:29-42`；`server/src/app.js:16-29`。见 P1-3 |
| 3 | P0 | **通过**：验签显式 HS256 白名单，none 及要求的大小写变形均有拒绝测试 | `server/src/middlewares/authenticate.js:13-18`；`server/tests/authenticate.test.js:62-80` 覆盖 HS512/none，第 82-100 行覆盖 None/NONE/nOnE 并断言 401/1007 |
| 4 | P0 | **通过**：当前 900 秒 access token + 7 天 refresh token 是合理的短期访问令牌与轮换会话组合；登出后 access token 剩余有效是已声明折中 | `server/.env.example:24-27`、`server/.env:13-14`；`server/src/config/env.js:18-20`；轮换与哈希见 `server/src/utils/token.js:14-20`。SPEC 已声明无状态 access token 登出边界：`docs/specs/L3-BPC-SPEC-001-用户注册.md:170-174`。localStorage XSS 风险也已在第 214 行声明 |
| 5 | P0 | **通过**：全部 SQL 使用 `pool.execute` 固定文本和 `?` 参数，无 SQL 拼接、无 SELECT *、无动态表列名 | `server/src/repositories/user.repository.js:3-44`；`server/src/repositories/refresh-token.repository.js:3-49`；连接池禁 multipleStatements：`server/src/db/pool.js:4-16` |
| 6 | P0 | **问题**：直连时未发现 XFF 绕过；Nginx 部署下 trust proxy 缺失会破坏单 IP 限流，实际定级 P1 | `server/src/app.js:10-50`；`server/src/routes/auth.routes.js:13-39`；`.trae/rules/deployment.md:43-45`。见 P1-2；真实代理行为未运行验证 |
| 7 | P0 | **问题**：只存 SHA-256 摘要、顺序重用检测、按当前用户 token 登出/按用户全量重用吊销均已实现；但并发事务竞态可使全量吊销闭环失效 | 摘要：`server/src/utils/token.js:14-20`、`server/migrations/002_create_refresh_tokens.sql:7`；重用：`server/src/services/auth.service.js:78-105`；登出粒度：第 117-127 行；P0-1 为阻断问题 |
| 8 | P1 | **问题（实现通过、关键测试不足）**：唯一索引兜底与 ER_DUP_ENTRY→409/1002 已实现，但并发 T-6 未测试 | `server/migrations/001_create_users.sql:6,11`；`server/src/services/auth.service.js:48-60`；顺序大小写重复测试 `server/tests/auth.service.test.js:47-68`。没有真实并发用例，见 P1-5 |
| 9 | P1 | **问题**：后端 trim+lowercase 入库前统一且唯一索引有效；前端即时规则未完全对齐，实际不一致项定级 P2 | `server/src/schemas/auth.schema.js:5-10`；`server/src/services/auth.service.js:48-53,63-65`；`client/src/views/RegisterView.vue:18-27,52-54`；`client/src/views/LoginView.vue:18-24,34-36`。见 P2-3 |
| 10 | P1 | **通过**：bcrypt cost 12，60 字符哈希放入 VARCHAR(100) 有足够空间；不存在长度截断设计 | `server/src/utils/password.js:3-11`；`server/migrations/001_create_users.sql:7`；SPEC 也明确固定 60 字符：`docs/specs/L3-BPC-SPEC-001-用户注册.md:17-19`。测试未断言 cost，见 P1-5 |
| 11 | P1 | **通过**：已审查的成功、业务失败、限流、404、JSON 解析失败与 500 响应均统一 `{code,message,data}` | `server/src/controllers/auth.controller.js:47-105`；`server/src/middlewares/error-handler.js:4-22`；`server/src/middlewares/validate.js:3-14`；`server/src/app.js:32-50`；`server/src/routes/auth.routes.js:19-24` |
| 12 | P1 | **问题**：同一 JS 运行时并发 401 共用一次刷新，刷新自身 401 不会递归；但自动刷新后登出使用旧 token、重放异常误清会话、失败等待者重复副作用、logout 排除自动刷新等边界有缺陷 | `client/src/api/http.ts:41-99`；`client/src/stores/auth.ts:13-17,39-54`；`server/src/services/auth.service.js:117-127`。见 P1-1、P1-6、P2-4 |
| 13 | P2 | **问题**：无反向依赖和循环依赖，但存在 controller 跨层及 service HTTP 耦合；依项目强制规则实际定级 P1 | `server/src/controllers/auth.controller.js:1-3,17-27`；`server/src/services/auth.service.js:43-45,55-59,71-73,107-112`。见 P1-4 |
| 14 | P2 | **通过**：业务错误码集中且与规格 1001～1007、5000 对齐；命名总体清晰，必要安全注释存在；未发现 console.log、debugger、TODO/FIXME 调试残留 | `server/src/utils/errors.js:1-19`；`server/src/services/auth.service.js:3-4,120-121`；`server/src/utils/password.js:3-4`。全量 `server/src`、`client/src` 检索无上述调试残留；文档历史残留另见 P2-5 |
| 15 | P2 | **问题**：30 个规格点仅 6 项可判定已覆盖，14 项部分覆盖、10 项未覆盖；关键缺口按规则实际定级 P1 | 详见第七章逐行映射及 P1-5；本次未执行测试，仅静态审查 |

## 六、接口契约与数据模型一致性补充

| 项目 | 结论 | 证据 |
| --- | --- | --- |
| POST `/api/auth/register` | **通过**：201、统一响应、只返回 access token，不返回 refreshToken | `server/src/routes/auth.routes.js:38`；`server/src/controllers/auth.controller.js:29-55`；`server/src/services/auth.service.js:48-61` |
| POST `/api/auth/login` | **通过**：200、access+refresh，错误凭据统一 401/1005，不存在账号仍执行 verifyPassword | `server/src/routes/auth.routes.js:39`；`server/src/services/auth.service.js:3-4,63-76`；`server/src/controllers/auth.controller.js:57-65` |
| POST `/api/auth/refresh` | **部分一致**：成功响应与顺序轮换符合；并发重用安全闭环不符合，见 P0-1 | `server/src/routes/auth.routes.js:40`；`server/src/services/auth.service.js:78-105` |
| GET `/api/auth/me` | **基本一致**：有效 token 返回规定资料，用户不存在 404/1004；严格格式边界见 P2-6 | `server/src/routes/auth.routes.js:41`；`server/src/controllers/auth.controller.js:77-93`；`server/src/services/auth.service.js:107-115` |
| POST `/api/auth/logout` | **部分一致**：服务端正常幂等及按 token 粒度吊销符合；前端自动刷新后/ access token 过期后不能保证吊销当前会话，见 P1-1 | `server/src/routes/auth.routes.js:42`；`server/src/services/auth.service.js:117-127`；`client/src/stores/auth.ts:39-46` |
| users 表 | **通过**：主键、邮箱唯一、VARCHAR(100)、时间字段、字符集均与 SPEC 一致 | `server/migrations/001_create_users.sql:4-14`；`docs/specs/L3-BPC-SPEC-001-用户注册.md:12-24` |
| refresh_tokens 表 | **与 SPEC 一致但与全局数据库规则有差异**：摘要、过期、吊销、外键、索引符合；updated_at 与回滚见 P2-1/P2-2 | `server/migrations/002_create_refresh_tokens.sql:4-17`；`docs/specs/L3-BPC-SPEC-001-用户注册.md:32-44`；`.trae/rules/database.md:24-29,57-60` |

## 七、T-01～T-30 与规格实际 T-1～T-30 的逐行覆盖表

判定口径：

- **已覆盖**：现有自动化断言直接覆盖该编号的核心预期；若仅为服务/中间件单元级，会在证据中说明。
- **部分覆盖**：有相关断言，但缺少该编号明确要求的 HTTP、真实存储、关键副作用或完整场景。
- **未覆盖**：没有可执行断言命中核心场景；仅有实现代码不算测试覆盖。
- 历史手工实测描述不计入自动化覆盖；本次没有执行任何测试。

| 用户编号 / 规格编号 | 规格要点 | 测试文件与行号证据 | 覆盖判定 | 缺口说明 |
| --- | --- | --- | --- | --- |
| T-01 / T-1 | 合法注册 201，id/email/token，库中 bcrypt 且非明文 | `server/tests/auth.service.test.js:29-45`；`server/tests/token.test.js:9-22` | **部分覆盖** | 覆盖 service 字段、bcrypt 可校验和 token 声明；无 201 HTTP 集成、无真实 MySQL、未断言 cost 12 |
| T-02 / T-2 | 非法邮箱 400/1001，不写库 | `server/tests/auth.schema.test.js:12-17` | **部分覆盖** | 只断言 safeParse 失败和 message，未断言 HTTP/code，也未验证 repository 未调用 |
| T-03 / T-3 | 7 位、纯字母、纯数字均 400/1001 | `server/tests/auth.schema.test.js:19-35` | **部分覆盖** | 三种输入均断言失败，但无 400/1001 契约断言 |
| T-04 / T-4 | 64 位合规密码 201 | `server/tests/auth.schema.test.js:37-43` | **部分覆盖** | 只覆盖 schema 通过及长度，没有注册成功 201；超过 64 位另有第 45-50 行反例 |
| T-05 / T-5 | 大小写不同重复邮箱 409/1002 | `server/tests/auth.service.test.js:47-68` | **已覆盖（服务单元级）** | 明确断言 AppError、409、1002 和 message；真实唯一索引并发另由 T-6 检验 |
| T-06 / T-6 | 同邮箱并发仅一条 201、一条 409 | 无并发用例；相近顺序测试为 `server/tests/auth.service.test.js:47-68`；实现为 `server/src/services/auth.service.js:52-59` | **未覆盖** | 无 Promise.all/屏障、无真实数据库唯一索引竞争，不能证明并发结果 |
| T-07 / T-7 | 注册超限 429/1003 | 无限流用例；实现为 `server/src/routes/auth.routes.js:28-31,38`、第 19-24 行 | **未覆盖** | 未触发第 11 次请求，也未验证独立 IP、窗口和响应结构 |
| T-08 / T-8 | 响应与日志无密码明文 | `server/tests/auth.service.test.js:29-45`；`server/tests/token.test.js:9-22` | **部分覆盖** | 验证哈希可校验、JWT 无 password 字段；没有序列化完整响应或捕获日志，token 脱敏也缺失（P1-3） |
| T-09 / T-9 | 前端空表单、非法邮箱、确认密码不一致，不发请求 | 无客户端测试；实现为 `client/src/views/RegisterView.vue:18-47`；`client/package.json:6-10` 无 test 脚本 | **未覆盖** | 无表单校验及 API mock 调用次数断言 |
| T-10 / T-10 | 前端 409 显示“该邮箱已被注册” | 无客户端测试；实现为 `client/src/views/RegisterView.vue:56-60,81` | **未覆盖** | 无 409/1002 mock、字段错误渲染断言 |
| T-11 / T-11 | token 可验，sub/email/TTL 正确，payload 无密码 | `server/tests/token.test.js:9-22` | **已覆盖** | 明确验证 HS256、sub、email、exp-iat=900、password/passwordHash 不存在 |
| T-12 / T-12 | JWT_SECRET 缺失或短于 32 启动失败且原因明确 | 无 env 测试；实现为 `server/src/config/env.js:3-5,18,23-29` | **未覆盖** | 未分别注入缺失/短密钥并断言 fail fast 与不泄露敏感值 |
| T-13 / T-13 | 正确登录 200，返回双 token，库中仅存 refresh 摘要 | `server/tests/auth.login-refresh.test.js:95-112`；真实摘要工具另测于 `server/tests/token.test.js:31-39` | **部分覆盖** | 覆盖 service 双 token 和 TTL；无 200/真实 DB。fake 的 `sha256:${token}` 含原文（第 82-87 行），不能单独证明不可逆摘要存储 |
| T-14 / T-14 | 密码错误/邮箱不存在均 401/1005 且消息一致 | `server/tests/auth.login-refresh.test.js:114-132` | **已覆盖（服务单元级）** | 两个场景均明确断言 401、1005、同一 message；真实 bcrypt 等时比较未做计时或调用参数断言 |
| T-15 / T-15 | 有效 refresh 成功，双 token 更新，旧 token 吊销 | `server/tests/auth.login-refresh.test.js:134-145` | **部分覆盖** | 断言新 refresh 不同、旧记录 revokedAt、新记录有效；未组合刷新路由并断言 HTTP 200，也无真实 DB 集成 |
| T-16 / T-16 | 重用已吊销 token 401/1006，并吊销该用户全部 token | `server/tests/auth.login-refresh.test.js:147-162` | **已覆盖（顺序服务场景）** | 明确断言 401/1006 和全部记录吊销；并发时序未覆盖且存在 P0-1 |
| T-17 / T-17 | refresh 过期或不存在均 401/1006 | `server/tests/auth.login-refresh.test.js:164-178` | **部分覆盖** | 两场景均断言 code 1006，但没有断言 401 和统一 message |
| T-18 / T-18 | 登录超限 429/1003 | 无限流用例；实现为 `server/src/routes/auth.routes.js:33-39`、第 19-24 行 | **未覆盖** | 未覆盖阈值、窗口、独立 IP、429 响应及代理场景 |
| T-19 / T-19 | 有效 access token 调 `/me` 返回 200 和 id/email/createdAt | 中间件：`server/tests/authenticate.test.js:20-31`；资料 service：`server/tests/auth.login-refresh.test.js:180-196` | **部分覆盖** | 组件分别测试，但未组合 GET 路由、未断言 HTTP 200；profile 测试也未明确断言 createdAt |
| T-20 / T-20 | 无 token、格式错误、签名错误、过期均 401/1007 | `server/tests/authenticate.test.js:33-60` | **已覆盖（中间件级）** | 缺失/Bearer 空/Basic、错误签名、过期均断言 401/1007；额外段严格性边界另见 P2-6 |
| T-21 / T-21 | HS512、none/None/NONE 等变形均 401/1007 | `server/tests/authenticate.test.js:62-100` | **已覆盖（中间件级）** | HS512、小写 none、None、NONE、nOnE 均有 token 构造和 401/1007 断言 |
| T-22 / T-22 | token 有效但用户删除，404/1004 | `server/tests/auth.login-refresh.test.js:180-196` | **部分覆盖** | service 对不存在用户明确断言 404/1004，但没有“有效 JWT → middleware → /me”组合测试 |
| T-23 / T-23 | 携 access token 登出 200，refresh 被吊销，再刷新 401 | `server/tests/auth.login-refresh.test.js:198-213` | **部分覆盖** | 覆盖 service 吊销及再刷新 code 1006；未覆盖路由鉴权和 200，也未断言再刷新 401 |
| T-24 / T-24 | 重复登出、未知 token、他人 token 均 200，他人 token 不吊销 | `server/tests/auth.login-refresh.test.js:215-237` | **部分覆盖** | 三种场景均验证无报错/返回 revoked 状态，他人记录保持未吊销；没有 logout 路由级 HTTP 200 与统一响应断言 |
| T-25 / T-25 | 未携有效 access token 登出 401/1007 | 通用中间件测试：`server/tests/authenticate.test.js:33-60`；logout 挂载：`server/src/routes/auth.routes.js:42` | **部分覆盖** | 中间件拒绝行为有断言，但没有 logout 路由级测试证明鉴权顺序与响应 |
| T-26 / T-26 | 登录后跳 `/profile`、展示邮箱、localStorage 有 token | 无客户端测试；相关实现 `client/src/views/LoginView.vue:26-44`、`client/src/stores/auth.ts:19-27`、`client/src/views/ProfileView.vue:47-57` | **未覆盖** | 无登录 mock、路由、渲染和存储联合断言 |
| T-27 / T-27 | 刷新页面直达 `/profile` 保持登录 | 无客户端测试；相关实现 `client/src/stores/auth.ts:13-17`、`client/src/router/index.ts:29-40`、`client/src/views/ProfileView.vue:17-25` | **未覆盖** | 无重新创建 store/router 的持久化场景测试 |
| T-28 / T-28 | access token 过期自动刷新一次并重放，无感 | 无客户端测试；实现为 `client/src/api/http.ts:41-99` | **未覆盖** | 无并发 401、刷新次数、Authorization 更新、原请求仅重放一次及失败队列断言；重放异常误清会话的实现缺陷见 P1-6 |
| T-29 / T-29 | refresh 失效时清 token、提示并跳 `/login` | 无客户端测试；实现为 `client/src/api/http.ts:80-89` | **未覆盖** | 无刷新自身 401、清理、单次提示、路由和 Pinia 状态断言 |
| T-30 / T-30 | 点击退出，服务端吊销、本地清空、回 `/login` | 后端部分：`server/tests/auth.login-refresh.test.js:198-213`；前端无测试，实现为 `client/src/views/ProfileView.vue:27-36`、`client/src/stores/auth.ts:39-54` | **部分覆盖** | 缺少点击、localStorage 和路由测试；自动刷新后会吊销旧 token 的缺陷见 P1-1 |

**覆盖统计**：已覆盖 6 项（T-05、T-11、T-14、T-16、T-20、T-21）；部分覆盖 14 项；未覆盖 10 项。该统计是测试证据映射，不代表实现只有 6 项可用，也不代表未执行测试已经失败。

## 八、未验证项与测试执行状态

### 8.1 测试执行状态

**本次未执行测试，仅静态审查。**

- `server/package.json:10-14` 提供 `node --test "tests/*.test.js"` 脚本；本次没有运行，因此不声明 28/28 通过。
- `client/package.json:6-10` 有 build/type-check 但没有 test；本次没有运行 `vue-tsc` 或 Vite build，因此不声明类型检查/构建通过。
- 未运行真实 MySQL 迁移、接口请求、并发压测、限流验证或浏览器端操作。
- 未获得与当前工作区绑定的 test-writer 原始结果；所有“已覆盖”均表示静态存在相应断言，不表示这些断言本次执行成功。

### 8.2 未验证事项

| 未验证项 | 当前可确认证据 | 后续要求 |
| --- | --- | --- |
| `server/.env` 是否被 Git 跟踪、是否进入提交历史 | `.gitignore:4-6` 正确；`server/.env:6,12` 有敏感值；评审环境执行 Git 时返回 `git is not recognized` | 由具备 Git 只读权限的人核查索引和历史；若已跟踪，按 P0 处理，撤销跟踪并轮换 JWT_SECRET、DB 密码，必要时清理历史 |
| 本次改动 diff 是否触碰禁区、锁文件是否仅由包管理器正常变化 | 评审环境无可用 `git` 命令，无法取得 diff/状态证据 | 合入前补做 diff 禁区核查；本报告不能给出“diff 无禁区改动”的通过结论 |
| Nginx 实际代理跳数、XFF 头清洗与限流运行行为 | 代码未设置 trust proxy；部署规范声明 Nginx 反代 | 在目标拓扑验证不同终端 IP 与伪造 XFF；修复 P1-2 后复测 |
| P0-1 的真实数据库交错复现 | 静态源码可证明存在未串行化窗口 | 用真实 MySQL 并发集成测试确认修复，不以内存 fake 代替 |
| 前端单飞、跨标签页、刷新后登出和浏览器路由 | 只有静态实现，无客户端测试与本次浏览器执行 | 按 P1-1、P2-4 和 T-26～T-30 补充自动化/浏览器验证 |
| 可运行、lint、类型检查、依赖漏洞与生产构建 | 本次未执行构建、测试、lint 或依赖漏洞扫描；Git 状态命令因环境无可用 `git` 而未完成 | 合入前提供可复现执行输出；不得把静态阅读等同于运行通过 |

## 九、总结与闭环要求

1. **首先阻断处理 P0-1**：refresh token 的原子消费本身实现正确，但“读取—消费—重用全吊销—新 token 插入”没有形成事务闭环，必须修复并通过真实数据库并发复验。
2. **随后闭环 P1**：确保自动刷新后登出吊销最新会话；将原请求重放异常移出刷新失败清理分支；按受信代理拓扑修复 IP 限流；补齐 token/Authorization 日志脱敏；消除 controller 跨层和 service HTTP 耦合；补齐关键测试与可复现执行结果。
3. **P2 可排期但建议同批处理**：新增迁移而非修改已执行历史迁移，统一 REQ/SPEC v1.5 范围描述，补齐前端输入与刷新失败边界。
4. **安全边界说明**：当前没有证据证明 `.env` 已误提交，也没有证据表明现有日志调用已经输出 token，故未将这两项虚报为已发生 P0 泄露；但 Git 跟踪状态必须在合入前核查，脱敏缺口仍须修复。
5. **复评条件**：P0/P1 修复后，由开发角色提交变更说明与自测证据，test-writer 提交覆盖上述新增分支的执行结果，reviewer 对照本报告逐项复验，直至全部闭环。

## 十、复评（v1.1，2026-12-13）

> 本章为复评结论，与前述初评章节冲突时**以本章为准**。初评章节保留原样，用于追溯问题演进。

### 10.1 复评方式与本次执行证据

- **方式**：不采信开发自述，逐文件重读 `server/src` 全部 19 个源码文件、3 份迁移及其 down 脚本、6 个测试文件、`client/src` 相关文件，并独立执行命令取证。
- **环境**：WSL2 Ubuntu + Node v22.24.0（`/root/.nvm/versions/node/v22.24.0`），MySQL 由 `server/.env` 指向 `127.0.0.1:3306/bpc`（`server/.env:3-7`，本报告不复制敏感值）。
- **本次独立执行的命令与结果**：

| 命令 | 结果 |
| --- | --- |
| `npm test`（`server/`，Node 22） | `# tests 30 / # pass 29 / # fail 0 / # skipped 1`；跳过项即 `server/tests/refresh.concurrency.test.js:6` |
| `RUN_DB_TESTS=1 node --env-file=.env --test tests/refresh.concurrency.test.js` | `ok 1 … # pass 1 / # fail 0`，真实 MySQL 并发场景通过（耗时 7.1s） |
| `RUN_DB_TESTS=1 node --test tests/refresh.concurrency.test.js`（不加载 .env） | `not ok 1`，报 `环境变量校验失败：DB_HOST/DB_USER/DB_PASSWORD/DB_NAME/JWT_SECRET: Required`，见 P2-9 |
| `npm run build`（`client/`，含 `vue-tsc --noEmit`） | `✓ 1699 modules transformed … ✓ built in 34.93s`，无类型错误；该命令重新生成 `client/dist/`（构建产物，未改动源码） |
| HTTP 实测（对 WSL 内已运行的 `127.0.0.1:3000` 实例，本次未重启也未停止该进程） | `GET /api/auth/me` 无 token → `401 / 1007 / 缺少访问令牌`；`POST /api/auth/refresh {}` → `400 / 1001`；`POST /api/auth/logout` 未知 token 且无 Authorization → `200 / code 0`；`POST /api/auth/login` 不存在账号 → `401 / 1005`；登录体带多余字段 → `400 / 1001`，消息为英文 zod 原文（见 P2-10） |
| pino 脱敏实测（临时脚本，位于系统临时目录，未写入工作区） | 输出 `"password":"[REDACTED]","token":"[REDACTED]","refreshToken":"[REDACTED]","req":{"headers":{"authorization":"[REDACTED]","cookie":"[REDACTED]"},"body":{"password":"[REDACTED]","refreshToken":"[REDACTED]"}}` |
| `SHOW COLUMNS/SHOW INDEX FROM refresh_tokens` | 列：`id,user_id,token_hash,expires_at,revoked_at,created_at,updated_at`；索引：`PRIMARY,uk_refresh_tokens_token_hash,idx_refresh_tokens_user_id` |
| `git status` / `git ls-files`（WSL 内 git 2.34.1） | `fatal: not a git repository`。工作区**当前未纳入 Git 版本控制**，因此既不存在 `.env` 被跟踪的前提，也无法提供 diff/禁区核查证据 |

### 10.2 P0/P1/P2 逐项闭环判定

| 编号 | 初评级别 | 复评判定 | 复评证据 |
| --- | --- | --- | --- |
| P0-1 refresh 重用检测无事务闭环 | P0 | **已闭环** | `server/src/services/auth.service.js:86-121` 将「读取快照 → `lockById` 锁用户行 → `findByHashForUpdate` 重读 → 消费 / 重用吊销 → 签发新 token」全部放入同一事务；`server/src/db/pool.js:18-31` 新增 `withTransaction`（含 rollback/release）；`server/src/repositories/user.repository.js:37-44` 的 `lockById ... FOR UPDATE`；`server/src/repositories/refresh-token.repository.js:33-50,52-59,68-73` 均接受事务连接。真实 MySQL 并发实测 `server/tests/refresh.concurrency.test.js:19-34` 通过：并发刷新 1 成 1 败（败者 1006），且胜出的新 token 再刷新亦 1006，即不存在残留可用会话 |
| P1-1 自动刷新后登出用旧 token | P1 | **已闭环（残留 P2-8）** | `server/src/routes/auth.routes.js:42` 登出仅保留 `validate(logoutSchema)`，不再挂 `authenticate`；`client/src/stores/auth.ts:39-48` 登出自 `getRefreshToken()` 读 storage 最新值；`server/src/services/auth.service.js:142-153` 只按 refresh token 吊销。HTTP 实测无 Authorization 登出返回 `200` |
| P1-2 无 trust proxy 致代理下限流共享桶 | P1 | **已闭环（附部署前置条件）** | `server/src/config/env.js:18` 新增 `TRUST_PROXY_HOPS`（0-10，默认 0）；`server/src/app.js:14-16` 仅在 `>0` 时 `app.set('trust proxy', n)`，保留 express-rate-limit 默认 keyGenerator。**注意**：`server/.env` 目前未设置该项（grep 无匹配），部署于 Nginx 单跳时必须显式设为 1，否则限流仍按代理 IP 统计；另需注意取值过大等于信任客户端 XFF |
| P1-3 日志仅脱敏密码 | P1 | **已闭环（残留 P2-11）** | `server/src/utils/logger.js:8-23` 现覆盖 `req.body.password`、`req.body.refreshToken`、`req.headers.authorization`、`req.headers.cookie`、`password/passwordHash/password_hash/token/accessToken/refreshToken/authorization`；实测全部输出 `[REDACTED]`（见 10.1） |
| P1-4 controller 跨层 + service 带 HTTP 状态码 | P1 | **已闭环** | 新增组合根 `server/src/container.js:1-29`；`server/src/controllers/auth.controller.js:1` 只 import `authService`，不再 import repositories；`server/src/services/auth.service.js:1,49,62,77,136` 只抛 `DomainError`（`server/src/utils/errors.js:22-30` 无 statusCode），状态码由 `server/src/middlewares/error-handler.js:21-25` 按 `DOMAIN_ERROR_STATUS`（`errors.js:32-37`）映射；`AppError` 仅保留在接口层（`authenticate.js:10,30`、`validate.js:9`） |
| P1-5 关键分支缺自动化证据 | P1 | **未闭环（部分收敛）** | 已补真实 MySQL 并发用例（`server/tests/refresh.concurrency.test.js`），但：① 仍无任何路由/controller/错误中间件的 HTTP 集成测试（30 个用例仍全为单元/中间件级）；② `client/package.json:6-11` 仍无 test 脚本，T-9、T-10、T-26～T-29 仍无前端自动化；③ T-6 并发注册、T-7/T-18 限流、T-12 环境变量 fail-fast 仍无用例；④ 伪哈希仍为 `sha256:${token}`（`server/tests/auth.login-refresh.test.js:93`），含原 token 文本的问题未改；⑤ 该并发用例默认 `skip`（`refresh.concurrency.test.js:4`），默认 `npm test` 不会执行它 |
| P1-6 重放失败被误判为刷新失败 | P1 | **已闭环** | `client/src/api/http.ts:97-110` 中 `try/catch` 仅包住 `getRefreshedToken()`，原请求重放在 catch 之外；清理与提示集中在 `http.ts:63-70,72-85` 的单飞所有者 |
| P2-1 `refresh_tokens` 缺 `updated_at` | P2 | **已闭环** | 新增 `server/migrations/003_add_refresh_tokens_updated_at.sql:1-2`（未改历史迁移）；实测表结构已含 `updated_at`（见 10.1） |
| P2-2 迁移无回滚脚本 | P2 | **已闭环** | 新增 `001_create_users.down.sql`、`002_create_refresh_tokens.down.sql`、`003_add_refresh_tokens_updated_at.down.sql`，001 的回滚顺序为先 `refresh_tokens` 后 `users`，与外键依赖一致 |
| P2-3 前端邮箱规则不一致 | P2 | **已闭环** | `client/src/views/RegisterView.vue:18-23,54` 与 `LoginView.vue:19-23,36` 均补 `max: 320` 并在提交前 `trim().toLowerCase()`；后端 `server/src/schemas/auth.schema.js:5-10` 未削弱，仍是安全边界 |
| P2-4 刷新失败重复清理/提示 | P2 | **已闭环** | `client/src/api/http.ts:72-85` 将清理、提示、跳转收敛到共享 Promise 的创建者，等待者只 `Promise.reject(refreshError)`（第 99-104 行） |
| P2-5 REQ/SPEC v1.5 范围矛盾 | P2 | **已闭环** | `docs/specs/L3-BPC-SPEC-001-用户注册.md:4,214,272,283` 与 `docs/requirements/L3-BPC-REQ-001-用户注册.md:22,61,74` 均升至 v1.6 并改写为「前端已纳入本期」；登出契约同步为「无需 access token」（`SPEC:165-175`），T-25 改为「未提供 refreshToken → 400/1001」（`SPEC:264`） |
| P2-6 Authorization/payload 严格性 | P2 | **已闭环** | `server/src/middlewares/authenticate.js:6-25` 要求恰好两段、scheme 为 Bearer、`sub` 匹配 `^[1-9]\d*$`、`email` 为字符串；对应用例 `server/tests/authenticate.test.js:103-138` |

**统计**：P0 1/1 闭环；P1 5/6 闭环（P1-5 未闭环）；P2 6/6 闭环。另新增/上移 7 项 P2（10.3）。

### 10.3 复评新增或遗留问题（均为 P2，不单独阻断，但应排期）

- **P2-7 规格未记录事务化与「胜出 token 也被吊销」的并发语义**：L3-BPC-SPEC-001 第 3.4 节仍只写「原子 UPDATE 消费，并发刷新仅一次成功」（`docs/specs/L3-BPC-SPEC-001-用户注册.md:140-144`），未描述用户级串行化，也未描述实测行为——并发刷新中失败一方会吊销成功一方刚签发的新 token，导致该用户需重新登录（`server/tests/refresh.concurrency.test.js:31-34` 即断言了这一行为；`server/src/services/auth.service.js:100-112`）。这是安全优先的合理取舍，但**属于可观察的接口行为变化，必须由 architect 写入规格**，否则验收口径与实现不一致。
- **P2-8 登出与在途刷新的竞态未消除**：`server/src/services/auth.service.js:142-153` 先读后写、无事务与锁；若请求体中的 token 已被在途刷新消费，函数返回 `revoked:false` 且**不会吊销其继任 token**，该新会话继续有效。前端 `client/src/stores/auth.ts:39-48` 在「读取 storage → 发出登出」之间同样可能被并发的自动刷新改写。建议按会话族（session family / 同一客户端 id）吊销，或在登出时同时吊销该用户的继任 token。
- **P2-9 并发用例的可运维性不足**：`server/tests/refresh.concurrency.test.js` 未加载 dotenv，`RUN_DB_TESTS=1 npm test` 会在导入 `container.js` 时因环境变量缺失直接失败（实测见 10.1），必须改用 `node --env-file=.env --test`，且 `server/package.json:13` 的 `test` 脚本未提供该入口。建议增加独立 `test:db` 脚本并在文档中写明。
- **P2-10 未知字段校验消息为英文原文且暴露校验库**：`server/src/middlewares/validate.js:8-9` 直接回传 `result.error.issues[0].message`，`.strict()` 下未知字段会返回 `Unrecognized key(s) in object: 'role'`（HTTP 实测）。与其余中文错误文案不一致，也暴露了 zod 细节。建议为 `unrecognized_keys` 提供中文文案或统一兜底。
- **P2-11 脱敏路径仅覆盖固定层级**：`server/src/utils/logger.js:9-21` 的 `token/accessToken/refreshToken/authorization` 为根级路径，`req.body.*`、`req.headers.*` 为显式枚举；对任意深层对象（如 `err.context.token`）不生效。建议补 `*.token`、`*.refreshToken` 等通配，并加日志捕获测试而非仅人工观察。
- **P2-12 事务缺少锁等待与超时控制**：`server/src/db/pool.js:18-31` 未设置隔离级别、`innodb_lock_wait_timeout` 或语句超时。同一用户刷新被用户行锁串行化后，热点账号在高并发下可能长时间排队，锁等待超时会以 500 返回而非 429/503。建议评估并显式配置。
- **P2-13 版本控制与 diff 证据缺失**：WSL 内 `git status` 返回 `fatal: not a git repository`，工作区未纳入 Git。因此「本次改动未触碰禁区」「锁文件仅由包管理器变更」仍无法以 diff 证明（初评第 8.2 节对应项**未验证状态不变**）；也意味着当前无法按项目约定通过提交信息与历史回滚。若为有意为之（预览工程），请在交接说明中标注。

### 10.4 T-1～T-30 覆盖变化

| 编号 | 初评判定 | 复评判定 | 变化说明 |
| --- | --- | --- | --- |
| T-16 重用已吊销 token 401/1006 + 全量吊销 | 已覆盖（顺序服务场景） | **已覆盖（含真实 MySQL 并发）** | `server/tests/refresh.concurrency.test.js:19-34`；并发下的全量吊销已实测 |
| T-23 携 refresh token 登出 200、再刷新 401 | 部分覆盖 | **部分覆盖（契约已变更）** | 规格改为无需 access token（`SPEC:165-175`）；服务层用例 `auth.login-refresh.test.js:204-219`，HTTP 仅人工实测，仍无路由级自动化 |
| T-24 重复登出、未知 token 均 200 | 部分覆盖 | **部分覆盖** | 服务层 `auth.login-refresh.test.js:221-233`；未知 token 的 200 已 HTTP 实测，未自动化 |
| T-25 未提供 refreshToken 登出 400/1001 | 部分覆盖（旧契约 401） | **部分覆盖** | 规格已改（`SPEC:264`）；`POST /api/auth/refresh {}` → `400/1001` 已 HTTP 实测，logout 与 refresh 共用同一 schema（`auth.schema.js:42`），但未对该路由单独断言 |
| T-20 / T-21 鉴权格式与算法白名单 | 已覆盖 | **已覆盖（更严格）** | 追加 `authenticate.test.js:103-138` 覆盖多余分段与 `sub/email` 校验（对应 P2-6） |
| 其余 23 项 | 见第七章 | **判定不变** | 见下 |

**复评覆盖统计**：已覆盖 6 项（T-05、T-11、T-14、T-16、T-20、T-21）；部分覆盖 14 项；未覆盖 10 项（T-06、T-07、T-09、T-10、T-12、T-18、T-26、T-27、T-28、T-29）。数量与初评相同——新增用例集中在 T-16 与 T-20/T-21 的深化，未触及注册并发、限流、环境变量与全部前端场景。

### 10.5 复评后仍未验证事项

| 未验证项 | 说明 |
| --- | --- |
| 真实 Nginx 单跳下的限流口径 | `TRUST_PROXY_HOPS` 代码路径已审查，但当前 `.env` 未设置，也未在真实代理拓扑验证两个不同客户端 IP 与伪造 XFF |
| 前端自动刷新、登出、路由的浏览器端行为 | 仅静态审查 + 构建通过；无前端测试框架，未做浏览器操作 |
| 并发注册 T-6、限流 T-7/T-18、fail-fast T-12 | 仍无用例；本次未执行压测 |
| 本次改动 diff 与禁区/锁文件 | 工作区非 Git 仓库，无法取得 diff（见 P2-13） |
| 生产构建的安全配置（sourcemap 等） | 已确认构建成功，未在报告内展开核对 `client/vite.config.ts` |

### 10.6 复评结论

**不通过（仅剩 P1-5 一项阻断）。**

1. P0 已闭环：refresh 全流程事务化，并以真实 MySQL 并发用例证明「检测到重用后不残留可用新会话」，无残留 P0。
2. P1-1～P1-4、P1-6 已闭环，且均有代码 + 实测/用例双重证据；P1-2 与 P2-7 需随部署与规格同步（`TRUST_PROXY_HOPS=1`、并发刷新语义入规格）。
3. P1-5 未闭环：至今没有任何 HTTP 层集成测试与前端自动化，T-6/T-7/T-12/T-18/T-26～T-29 仍完全无覆盖，唯一真实数据库用例默认跳过。按 `.trae/rules/project_rules.md` 交付门槛（关键分支有断言、测试范围内全部通过），该状态不能标记完成。
4. 解除阻断的最小条件：① 增加至少一条走真实 HTTP + MySQL 的路由级集成测试（覆盖注册 201/409、登录 401/1005、refresh 401/1006、logout 200/400 与 429）；② 为前端引入 vitest 并覆盖 T-26～T-30（单飞刷新、刷新失败清理、刷新后登出）；③ 修正伪哈希测试；④ 提供 `npm run test:db` 或等价入口与可复现输出。
5. 全部 P2 建议同批处理，其中 P2-7（规格语义）与 P2-13（版本控制）属于流程性事项，需 architect / 项目负责人确认。
