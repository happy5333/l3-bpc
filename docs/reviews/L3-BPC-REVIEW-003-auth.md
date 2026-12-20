# L3-BPC-REVIEW-003 认证模块复评（L3-BPC-REVIEW-002 修复后）

## 一、评审元信息

| 项目 | 内容 |
| --- | --- |
| 评审编号 | L3-BPC-REVIEW-003 |
| 与前序报告关系 | 复评 L3-BPC-REVIEW-002 的 3 个 P1 与 8 个 P2；**本报告结论取代 L3-BPC-REVIEW-001 / L3-BPC-REVIEW-002**，前两份原文保留为历史记录（本轮未改动 `docs/reviews/L3-BPC-REVIEW-002-auth.md`） |
| 同名旧稿说明 | 本文件此前的草稿基于 SPEC v1.11；本稿按当前仓库（SPEC v1.12）重新核验后**整篇覆盖**，以本稿为准 |
| 评审对象 | 注册、登录、access token 鉴权、refresh token 轮换与重用检测、登出、Origin 校验、前端登录态（内存 access token + httpOnly 会话 Cookie + 跨标签 Web Locks 串行化） |
| 关联需求 | `docs/requirements/L3-BPC-REQ-001-用户注册.md`（FR-1～FR-11） |
| 关联规格 | `docs/specs/L3-BPC-SPEC-001-用户注册.md` v1.12（状态行 `:4`、变更记录 `:339`，两者版本号一致） |
| 评审日期 | 2026-12-14 |
| 评审角色 | reviewer |
| 评审方式 | **纯静态审查**（本角色无命令执行权限）。所有代码/用例结论均来自本人直接读取的文件与行号；开发侧声明的实跑结果仅作为参考，**未经本人复现**，已在第二、七章单独标注 |
| 路径说明 | 相对路径均相对于 `c:\Users\Administrator\Documents\BPC_001` |

## 二、评审范围与执行证据

### 2.1 本人完整阅读的文件

1. 前端源码 6 个：`client/src/utils/auth-lock.ts`、`client/src/api/http.ts`、`client/src/api/auth.ts`、`client/src/utils/access-token.ts`、`client/src/stores/auth.ts`、`client/src/router/index.ts`、`client/src/main.ts`、`client/src/views/LoginView.vue`、`client/src/views/ProfileView.vue`、`client/src/views/RegisterView.vue`（前 95 行）。
2. 前端测试 7 个：`client/tests/` 下 `auth-lock.spec.ts`、`auth-http.spec.ts`、`auth-store.spec.ts`、`login-view.spec.ts`、`profile-view.spec.ts`、`router-guard.spec.ts`、`setup.ts`，以及 `client/vitest.config.ts`、`client/vite.config.ts`、`client/tsconfig.json`、`client/package.json`。
3. 后端源码 13 个：`app.js`、`server.js`、`container.js`、`routes/auth.routes.js`、`controllers/auth.controller.js`、`services/auth.service.js`、`repositories/user.repository.js`、`repositories/refresh-token.repository.js`、`middlewares/authenticate.js`、`middlewares/origin-check.js`、`middlewares/error-handler.js`、`middlewares/validate.js`、`schemas/auth.schema.js`、`config/env.js`、`db/pool.js`、`utils/errors.js`、`utils/logger.js`、`utils/refresh-cookie.js`。
4. 后端测试 9 个：`server/tests/` 6 个单元文件 + `server/tests/integration/` 3 个集成文件，`server/package.json`、`server/.env.example`。
5. 文档：L3-BPC-SPEC-001 全文、L3-BPC-REQ-001 前 30 行、`.gitignore`、`.trae/rules/*`。
6. 检索项：`RUN_DB_TESTS`、`token-storage`、`console.log`、`debugger`、`SELECT *`、`process.env`、`localStorage`/`sessionStorage`/`BroadcastChannel`/`document.cookie`（跨 `server/src`、`client/src`、`server/tests`、`client/tests`）。

### 2.2 用例静态计数（本人逐文件统计，非执行）

| 范围 | 文件数 | 用例数 | 与开发侧声明 |
| --- | ---: | ---: | --- |
| `server npm test`（`tests/*.test.js`） | 6 | **36**（schema 9 + service 3 + login-refresh 9 + origin 5 + authenticate 7 + token 3） | 一致（36/36） |
| `server npm run test:db`（`tests/integration/*.test.js`） | 3 | **16**（auth.http 14 + refresh.concurrency 1 + token-cleanup 1） | 一致（16/16） |
| `client npm test`（`tests/**/*.spec.ts`） | 6 | **12**（auth-lock 2 + auth-http 2 + auth-store 3 + login 1 + profile 2 + router 2） | 一致（12/12） |

> 说明：以上是**静态计数**。我没有执行任何命令，`36/36`、`16/16`、`12/12`、`build 通过`、Docker/Nginx/浏览器双标签等结论均来自开发侧说明，本报告不把其当作评审证据，只作为交叉核对项。

### 2.3 无法核验的维度（客观限制）

- 当前目录**没有 Git 元数据**（`.git/HEAD`、`.git/config` 均不存在），无法生成 diff，因此「禁区文件是否被改动」「锁文件是否被手工编辑」只能按文件内容核查，不能按变更集核查。
- 无法执行测试与构建，无法复现运行时行为（详见第七章）。

## 三、总体结论

**有条件通过（可合入）。**

| 级别 | 数量 | 说明 |
| --- | ---: | --- |
| P0 | 0 | 未发现安全漏洞、密钥泄露、循环依赖、禁区触碰 |
| P1 | **0** | L3-BPC-REVIEW-002 的 3 个 P1 均已闭环（证据见第四章） |
| P2（新增） | 7 | 均为测试覆盖缺口、提示文案与规格措辞精度问题，不阻断合入（见第五章） |
| 遗留 P2 | 1 类 | T-8/T-9/T-10/T-12 仍无自动化用例（L3-BPC-REVIEW-002 已列出，非本轮回归） |

依据 `.trae/rules/project_rules.md:99-103`（P1 未闭环禁止标记完成）与 `:81-88`（通用交付门槛）：「有条件通过」对应本角色分级标准中「P2 可后续处理」，P0/P1 为 0，故不构成阻断；但第五章 7 项 P2 必须登记并跟踪闭环。

## 四、L3-BPC-REVIEW-002 问题逐项复核

### P1-1 多标签页并发刷新被判 reuse → **已闭环**（前端跨标签串行化）

- **实现**：`client/src/utils/auth-lock.ts:3-11` 定义锁名 `bpc-auth-session`（`:3`），`navigator.locks.request(name, () => task())`（`:7`），不支持时退化为直接执行（`:10-11`）。
- **三个调用点均已接入**（逐行核对）：
  1. `client/src/api/http.ts:61` — `restoreSession()` 内 `withAuthLock(requestRefresh)`；
  2. `client/src/api/http.ts:82` — 401 单飞刷新 `withAuthLock(requestRefresh)`，同页多请求仍由 `refreshPromise` 合并（`:68,80-97`）；
  3. `client/src/api/auth.ts:32-35` — `logout()` 改为 `withAuthLock(() => post('/auth/logout'))`。
- **不会自锁**：刷新用的是裸 `axios.post`（`http.ts:50-57`），不经过 `http` 实例拦截器，锁内不会再触发 401 刷新；三个调用点各自只获取一次锁，无嵌套重入；锁持有时间受 axios `timeout: 10_000`（`http.ts:33,52`）约束，不存在无限持有。
- **服务端语义未放宽**（符合规格要求「不得为并发刷新开绿灯」）：用户行锁 + `FOR UPDATE` 重读 + 消费（`server/src/services/auth.service.js:88-114`），`revokedAt` 命中即 `revokeAllByUserId`（`:102-105`），消费失败同样全量吊销（`:111-114`），SQL 见 `server/src/repositories/refresh-token.repository.js:78-83`。
- **规格同步**：§3.4 第 5 条（`docs/specs/L3-BPC-SPEC-001-用户注册.md:155`）、§4.3 第 9–10 条（`:248-249`）、测试点 T-35（`:312`）均已写明取舍与降级行为，且 §4.3.10 明确「不支持 Web Locks 时跨标签并发仍可能触发重用检测，属已知降级行为」——取舍已被规格裁决，评审侧不需要再要求改语义。
- **既有证据**：`client/tests/auth-lock.spec.ts:20-32`（走锁分支）、`:34-41`（退化分支）。
- **残留（不影响闭环，记入 P2-N3）**：`http.ts:61,82` 与 `auth.ts:34` 这三个接入点本身**没有断言**（前端用例只对 `withAuthLock` 工具做单测），若后续有人误删这两行，现有测试不会报警。
- **「浏览器双标签」实验**：开发侧给出「B 标签 refresh 推迟 4910ms 才发出」的实测，我**未复现**（无浏览器执行条件）。

### P1-2 前端测试不可运行 → **已闭环**

- 全量检索 `client/src`、`client/tests`：无 `token-storage`、无 `localStorage`/`sessionStorage` 写入（`client/src` 零匹配），旧契约已彻底清除。
- 现 6 个 spec / 12 用例，与当前实现逐条对齐（我核对了断言涉及的 API 签名与 DOM 选择器）：
  - `login-view.spec.ts:60-82`：表单提交 → `loginApi` 收小写邮箱（`:72`）、token 只进内存（`:73-75`）、`document.cookie` 不含 `bpc_refresh_token`（`:77`）、跳转 `profile`（`:79`）——与 `LoginView.vue:36-40`、`access-token.ts:1-14` 一致；
  - `profile-view.spec.ts:57-65`、`:67-85`：`fetchMe` 渲染邮箱；`logoutApi` **无参调用**（`:78`）→ 清内存（`:79-81`）→ 回 `/login`（`:82`），与 `ProfileView.vue:27-37`、`api/auth.ts:32-35` 一致；
  - `auth-http.spec.ts:62-85`：并发 401 只刷新 1 次（`:72`）、重放成功、`withCredentials: true`（`:73-76`）；`:87-99`：刷新失败只提示 1 次 + 跳转 1 次（`:96-98`）——与 `http.ts:80-97,112-121` 一致；
  - `auth-store.spec.ts:32-45`、`:47-57`、`:59-69`：bootstrap 成功/失败/已有令牌不重复刷新——与 `stores/auth.ts:34-42` 一致；
  - `router-guard.spec.ts:14-23`、`:25-33`：已登录访问 `/login` 回 `/profile`、未登录带 `redirect`——与 `router/index.ts:29-41` 一致。
- 判定：断言指向具体行为（调用次数、入参、内存/存储、路由名），未发现「只断言不抛错」的假通过写法。
- **残留**：用例未被 `tsconfig.json:21` 收录（见 P2-N4），且我未执行 `vitest`，12/12 为开发侧数据。

### P1-3 竞态用例跑不到 → **已闭环**

- 旧文件 `server/tests/refresh.concurrency.test.js` 已不存在；现文件为 `server/tests/integration/refresh.concurrency.test.js:1-38`。
- `RUN_DB_TESTS` 开关已移除，全仓检索无残留；文件头注释 `:4` 写明由 `npm run test:db` 执行。
- 脚本 glob 匹配：`server/package.json:14` 为 `node --env-file=.env --test "tests/integration/*.test.js"`，该文件路径命中；`npm test`（`:13`）只跑 `tests/*.test.js`，二者无重叠、无遗漏。
- 用例断言仍覆盖 P0 竞态语义：恰好 1 次成功、1 次 1006（`refresh.concurrency.test.js:26-28`），且胜出的新 token 在重用检测后同样失效（`:30-33`）。

### P2-1 规格版本不同步 → **已闭环**

- 状态行 `docs/specs/L3-BPC-SPEC-001-用户注册.md:4` 为 v1.12，变更记录末行 `:339` 亦为 v1.12，文件内无遗留 v1.9/v1.11 冲突表述。
- 状态仍写「待复评」，符合本轮尚未出具结论的事实；结论出具后由 architect 改为「已评审」（见第八章）。

### P2-2 `.env.example` 缺项 → **已闭环**

- `server/.env.example:22`（`REFRESH_RATE_LIMIT_MAX=60`）、`:26`（`ALLOWED_ORIGINS`）、`:35`（`TOKEN_CLEANUP_INTERVAL_MINUTES=60`）已补齐，与 `server/src/config/env.js:17,20-28,32` 一一对应，且每项均有用途注释（`:21,25,34`），满足 `.trae/rules/deployment.md:51-55`。
- 模板内只含占位值（`DB_PASSWORD=change_me` `:8`、`JWT_SECRET=dev_only_change_me_at_least_32_characters` `:29`），未写入任何真实密钥，未触碰禁区红线。

### P2-3 bcrypt 72 字节截断 → **已闭环（实现）/ 用例部分覆盖**

- `server/src/schemas/auth.schema.js:4-7` 定义 `withinBcryptLimit`（`Buffer.byteLength <= 72`）；注册 `.refine`（`:24`）、登录 `.refine`（`:35`）均已挂载；两侧字符上限统一为 64（`:22`、`:34`）。
- 与 SPEC `:61`、`:112`、T-40（`:317`）一致。
- 用例只覆盖注册侧（`server/tests/auth.schema.test.js:52-62`），登录侧无独立断言 → 记入 P2-N2。

### P2-4 T-6/T-7 无自动化用例 → **已闭环**

- 并发注册：`server/tests/integration/auth.http.test.js:318-336`，两个并发请求断言 `[201,409]`（`:327`）、冲突方 code 1002（`:331`）、库中仅 1 条（`:333-335`）。
- 注册限流：`auth.http.test.js:338-358`，10 次成功（`:341-348`）、第 11 次 429/1003（`:356-357`）。

### P2-5 未知路由复用 1004 → **已闭环**

- 新增 `ROUTE_NOT_FOUND = 1009`（`server/src/utils/errors.js:6`）；`server/src/middlewares/error-handler.js:9-11` 返回 `404 / 1009 / 接口不存在`；1004 仍专用于「用户不存在」（`errors.js:5` + `:36` 映射 404）。
- 用例 `auth.http.test.js:360-367` 断言 code 1009 与 message；SPEC 错误码表 `:94`、T-37 `:314` 已同步。

### P2-6 含 token 响应未声明不可缓存 → **已闭环**

- `server/src/controllers/auth.controller.js:19-23` 的 `sendSession` 统一 `res.set('Cache-Control', 'no-store')`，register（`:29`）、login（`:40`）、refresh（`:51`）三条成功路径共用该函数。
- 断言 `auth.http.test.js:155`（仅登录）；SPEC §3.3 `:114`、§3.4 `:146`、T-38 `:315` 已同步。刷新响应头无独立断言 → 归入 P2-N2。

### P2-7 refresh/logout 无独立限流 → **已闭环（实现）/ 无用例**

- `server/src/routes/auth.routes.js:38-46` 新增 `refreshLimiter`/`logoutLimiter`（60 次/分钟/IP，`REFRESH_RATE_LIMIT_MAX` 可配，`env.js:17`），挂载于 `:50`、`:52`；响应 429/1003 结构由 `createLimiter`（`:13-26`）统一。
- SPEC §3.4 `:144`、§3.6 `:178`、T-39 `:316` 已同步。
- 但 `auth.http.test.js` 只对 login（`:302-316`）与 register（`:338-358`）做了限流断言，refresh/logout 无限流用例 → 记入 P2-N1。

### P2-8 测试代码瑕疵 → **已闭环**

- `server/tests/integration/auth.http.test.js:7-9` 在导入 `app` 前保存并设置 `TRUST_PROXY_HOPS`，`:66-70` 在 `after` 中还原（含 `delete` 分支），不再跨文件污染。
- `server/tests/auth.service.test.js:7-8` 旧的「单行双语句」已拆分为正常格式。
- 说明：`node --test` 默认按文件进程隔离，即使未还原也只影响本文件，现写法已优于要求。

## 五、新增问题（P2，不阻断合入，需登记跟踪）

### P2-N1 T-39 无 HTTP 级用例（refresh / logout 限流）

- **级别**：P2
- **位置**：`server/tests/integration/auth.http.test.js`（全文 381 行，仅 `:302-316` 登录、`:338-358` 注册有限流断言）
- **依据**：SPEC T-39（`docs/specs/L3-BPC-SPEC-001-用户注册.md:316`）要求「`/api/auth/refresh`、`/api/auth/logout` 超限流阈值 → 429 / 1003」；`.trae/rules/project_rules.md:85`（关键分支有断言）。
- **证据**：限流器已实现并挂载（`server/src/routes/auth.routes.js:38-46,50,52`），但无任何用例触发 60 次阈值；当前只能靠 login 限流的同源机制间接推断。
- **建议**：补两条（`REFRESH_RATE_LIMIT_MAX` 可临时设为较小值或循环 60 次），断言第 61 次 429/1003，且 refresh 被限流时不得产生 token 轮换副作用。

### P2-N2 T-40 登录侧与 T-38 刷新响应头无独立断言

- **级别**：P2
- **位置**：`server/tests/auth.schema.test.js:52-62`（仅 `registerSchema`）；`server/tests/integration/auth.http.test.js:155`（仅登录响应头）
- **依据**：SPEC T-40 `:317`「注册与登录一致」、T-38 `:315`「登录、刷新响应头」。
- **证据**：`loginSchema` 的 `.refine`（`server/src/schemas/auth.schema.js:35`）与 `refresh` 的 `sendSession`（`server/src/controllers/auth.controller.js:51`）实现均存在，但无对应用例断言。
- **建议**：schema 测试补 `loginSchema` 74 字节用例；HTTP 测试补 `/refresh` 的 `cache-control: no-store` 断言。

### P2-N3 跨标签锁的「接入点」无断言，只测了工具函数

- **级别**：P2（P1-1 的核心修复是一行接线，回归无保护）
- **位置**：`client/tests/auth-lock.spec.ts:20-42`（仅 `withAuthLock`）；`client/src/api/http.ts:61,82`、`client/src/api/auth.ts:34` 未被任何用例覆盖
- **依据**：`.trae/rules/project_rules.md:85`；SPEC T-35 `:312`。
- **证据**：`auth-http.spec.ts:66` 只 spy `axios.post`，未 spy/mock `@/utils/auth-lock`；`profile-view.spec.ts` 也直接 mock `logout`，因此 `logout` 是否走锁无从验证。
- **建议**：在 `auth-http.spec.ts` 中 `vi.mock('@/utils/auth-lock')`，断言 `restoreSession()` 与 401 刷新各调用 `withAuthLock` 一次；在 `profile-view.spec.ts` 或 `auth.spec` 中断言 `logout()` 调用 `withAuthLock`。

### P2-N4 测试代码与 vitest 配置未纳入类型检查

- **级别**：P2
- **位置**：`client/tsconfig.json:21`（`include` 仅 `src/**` + `vite.config.ts`）、`:19`（`types` 无 `vitest/globals`）
- **依据**：`.trae/rules/project_rules.md:86`（静态检查通过）、`frontend.md`（TS 项目应覆盖测试代码）。
- **证据**：`npm run build` = `vue-tsc --noEmit && vite build`（`client/package.json:8`），`vue-tsc` 按 `include` 只检查 `src`；`client/tests/*.spec.ts` 与 `client/vitest.config.ts` 完全不在检查范围，vitest 只做 esbuild 转译，不做类型检查。故「build 通过」不能证明测试文件无类型错误。
- **建议**：新增 `tsconfig.test.json`（`include` 含 `tests/**/*.ts`、`types: ["vitest/globals"]`）并加入 `type-check` 脚本；或至少把 `vitest.config.ts` 纳入 `include`。

### P2-N5 登录密码超长提示复用了注册的复杂度文案

- **级别**：P2
- **位置**：`server/src/schemas/auth.schema.js:34`（登录 `.max(64, PASSWORD_MESSAGE)`，而 `PASSWORD_MESSAGE` 在 `:3` 定义为「密码需为 8-64 位且包含字母和数字」）
- **依据**：SPEC `:112`「登录不做复杂度校验，复杂度仅在注册时约束」。
- **证据**：登录输入 65 字符时返回的 message 会提示「包含字母和数字」，与实际规则不符，用户在登录页会被引导去改密码复杂度。
- **建议**：登录侧改用独立文案（如「密码长度不能超过 64 个字符」）。

### P2-N6 T-35 的规格措辞与实现语义不完全一致

- **级别**：P2（文档精度，非功能缺陷）
- **位置**：`docs/specs/L3-BPC-SPEC-001-用户注册.md:312`
- **证据**：T-35 写「只有一个标签页轮换 token，其余等待后**复用新会话**」；实现是「其余标签页在锁释放后**各自再轮换一次**」（`client/src/api/http.ts:61,82` 每次拿锁后都调用 `requestRefresh`），并非复用别人的令牌。最终效果（不触发重用检测）一致，但描述会让人误以为需要事件广播（`BroadcastChannel`）来共享 token。
- **建议**：architect 将措辞改为「串行轮换，任一时刻仅一个标签页持有 Cookie 并发起刷新，等待方随后用最新 Cookie 轮换」，避免后续实现者照字面另加广播机制。

### P2-N7 登出遇 429 时会话仍在服务端存活（观察项）

- **级别**：P2
- **位置**：`server/src/routes/auth.routes.js:52`（logout 挂 `logoutLimiter`）+ `client/src/stores/auth.ts:53-60`（`finally` 无条件 `clear()`）
- **证据**：登出被限流返回 429 时，服务端未删除记录也未清 Cookie，但前端已清内存并跳转登录页；用户直接刷新页面会因 Cookie 仍有效而被静默恢复为已登录，与「退出登录」的主观预期相反。
- **说明**：SPEC §4.3.6（`:245`）已接受「无论请求成败都清空内存状态并返回登录页」，故不判缺陷；仅建议在部署文档或后续版本中记录该边界（例如登出失败时禁用自动恢复，或提示用户「会话可能仍有效」）。

## 六、L3-BPC-SPEC-001 测试要点覆盖映射（T-1～T-40）

| 编号 | 状态 | 证据 |
| --- | --- | --- |
| T-1 | 覆盖 | `server/tests/auth.service.test.js:30-46`、`server/tests/integration/auth.http.test.js:90-106` |
| T-2 | 覆盖 | `server/tests/auth.schema.test.js:12-17`、`auth.http.test.js:127-136` |
| T-3 | 覆盖 | `auth.schema.test.js:19-35` |
| T-4 | 覆盖 | `auth.schema.test.js:37-43` |
| T-5 | 覆盖 | `auth.service.test.js:48-68`、`auth.http.test.js:108-125` |
| T-6 | 覆盖 | `auth.http.test.js:318-336` |
| T-7 | 覆盖 | `auth.http.test.js:338-358` |
| T-8 | **未覆盖** | 仅有脱敏配置 `server/src/utils/logger.js:8-34`（`err.*` 已补 `:21-32`），无用例捕获 pino 输出断言 `[REDACTED]` |
| T-9 | **未覆盖** | 实现 `client/src/views/RegisterView.vue:18-42`，`client/tests/` 无 register 用例 |
| T-10 | **未覆盖** | 实现 `RegisterView.vue:57-61`（1002 → 邮箱字段错误），无用例 |
| T-11 | 覆盖 | `server/tests/token.test.js:9-22` |
| T-12 | **未覆盖** | 实现 `server/src/config/env.js:35-42`（fail fast），无启动失败用例 |
| T-13 | 覆盖 | `auth.http.test.js:138-185`、`server/tests/auth.login-refresh.test.js:111-129` |
| T-14 | 覆盖 | `auth.http.test.js:167-184`、`auth.login-refresh.test.js:131-148` |
| T-15 | 覆盖 | `auth.http.test.js:223-251`、`auth.login-refresh.test.js:150-161` |
| T-16 | 覆盖 | `auth.http.test.js:240-251`、`auth.login-refresh.test.js:163-178` |
| T-17 | 覆盖 | `auth.http.test.js:253-259`、`auth.login-refresh.test.js:180-194` |
| T-18 | 覆盖 | `auth.http.test.js:302-316` |
| T-19 | 覆盖 | `auth.http.test.js:200-221` |
| T-20 | 覆盖 | `server/tests/authenticate.test.js:33-60` |
| T-21 | 覆盖 | `authenticate.test.js:62-101` |
| T-22 | 部分 | 服务层 404/1004：`auth.login-refresh.test.js:196-212`；HTTP 层「token 有效但用户已删除」仍无用例 |
| T-23 | 覆盖 | `auth.http.test.js:261-300`（含库中物理删除断言 `:280-285`） |
| T-24 | 部分 | 幂等已测 `auth.http.test.js:293-299`；「不影响其他 token」未断言 |
| T-25 | 覆盖 | `auth.http.test.js:253-259` |
| T-26 | 覆盖 | `client/tests/login-view.spec.ts:60-82`、`client/tests/profile-view.spec.ts:57-65` |
| T-27 | 覆盖 | `client/tests/auth-store.spec.ts:32-69`、`client/tests/router-guard.spec.ts:13-33` |
| T-28 | 覆盖 | `client/tests/auth-http.spec.ts:62-85` |
| T-29 | 覆盖 | `auth-http.spec.ts:87-99` |
| T-30 | 覆盖 | `profile-view.spec.ts:67-85` |
| T-31 | 部分 | 仅断言 Cookie 无 `Max-Age`（`auth.http.test.js:164-165`）；无关闭浏览器场景 |
| T-32 | 覆盖 | `auth.http.test.js:187-198`（login）、`:369-381`（refresh + logout） |
| T-33 | 部分 | dev 属性已断言 `auth.http.test.js:157-165`；生产 `Secure` 未实测（见第七章） |
| T-34 | 覆盖 | `auth.http.test.js:104,154,233` |
| T-35 | 部分 | 工具单测 `client/tests/auth-lock.spec.ts:20-42`；接入点无断言（P2-N3）；浏览器双标签仅开发侧口述 |
| T-36 | 覆盖 | `server/tests/integration/refresh.concurrency.test.js:5-38`，且命中 `server/package.json:14` 的 glob |
| T-37 | 覆盖 | `auth.http.test.js:360-367` |
| T-38 | 部分 | 登录响应头已断言 `auth.http.test.js:155`；刷新响应头无用例（P2-N2） |
| T-39 | **未覆盖** | 实现 `server/src/routes/auth.routes.js:38-46,50,52`；无 HTTP 用例（P2-N1） |
| T-40 | 部分 | 注册侧 `auth.schema.test.js:52-62`；登录侧有 `.refine`（`auth.schema.js:35`）但无用例（P2-N2） |

统计：**覆盖 28 / 部分 7 / 未覆盖 5**（L3-BPC-REVIEW-002 为 18 / 5 / 11；未覆盖项由 11 降至 5，且 5 项均非本轮新增回归）。

## 七、未验证项（如实列出，不猜测）

1. **测试与构建的真实结果**：`server npm test`、`npm run test:db`、`client npm test`、`client npm run build` 均为开发侧声明，我无命令执行权限，未复现。
2. **真实浏览器双标签并发刷新**：开发侧给出「B 标签推迟 4910ms」的时序数据；我只有 `auth-lock.spec.ts` 与调用路径证据。
3. **生产模式 Cookie `Secure`**：`server/src/utils/refresh-cookie.js:10` 依 `isProduction` 生效，未以 `NODE_ENV=production` 启动实测。
4. **日志脱敏运行时输出**：`server/src/utils/logger.js:21-32` 已补 `err.*`、`err.config.headers.*`、`err.response.config.headers.*`；未捕获 pino 实际输出。
5. **Docker Nginx 拓扑**：HTTP→HTTPS 301、index no-cache、hashed 资源 immutable、`/api` 代理、跨站 403/1008、代理后第 11 次 429 且 `X-Forwarded-For` 伪造无效——均未复现；代码层面 `server/src/app.js:15-17` 与 `env.js:19` 仅提供跳数配置。
6. **域名正式证书 / OCSP、HTTP/2 实际协商、操作系统防火墙与公网拓扑**：完全未验证（超出本轮代码评审范围）。
7. **Axios 真实错误链路**：`auth-http.spec.ts:29-37` 用构造的 `AxiosError` 验证，未经真实网络/浏览器环境。
8. **diff 级禁区与锁文件核查**：无 Git 元数据，只能按文件内容判断（未发现 `.env`、密钥、构建产物被写入仓库；`server/.env.example` 仅占位值）。

## 八、正向结论（已核对无问题）

1. **分层与依赖方向**：`routes → controllers → services → repositories`，组合根独立（`server/src/container.js:13-29`）；service 只抛 `DomainError` 不带状态码（`server/src/services/auth.service.js:48-50`），状态码集中在 `errors.js:34-39` 与 `error-handler.js:21-25`；repository 仅 SQL（`user.repository.js`、`refresh-token.repository.js` 全文无业务分支）。未发现反向依赖或循环依赖。前端 `views → stores → api → utils` 亦单向。
2. **SQL 安全**：两个 repository 全部 `execute(sql, params)`，无字符串拼接、无 `SELECT *`（全仓检索无匹配）。
3. **密钥与配置**：`process.env` 仅在 `server/src/config/env.js:35` 读取（测试文件除外）；`JWT_SECRET` 走 zod 校验（`env.js:29`）；`.gitignore:4-6` 忽略 `.env`/`.env*` 并放行 `.env.example`。
4. **调试残留**：`server/src`、`client/src` 无 `console.log`、无 `debugger`（检索命中仅存在于 `node_modules`）。
5. **Cookie 属性**：`refresh-cookie.js:7-12` 为 `httpOnly + sameSite=strict + path=/api/auth + secure(isProduction)`，不设 `maxAge`；清除时 `maxAge: 0`（`:24-26`）。
6. **JWT 算法白名单**：`authenticate.js:15` 显式 `algorithms: ['HS256']`，并有 HS512/none/None/NONE/nOnE 单测（`authenticate.test.js:62-101`）。
7. **响应格式统一**：成功 `{code:0,message:'ok',data}`、领域错误、限流（`app.js:49-55`、`auth.routes.js:19-24`）、404/1009（`error-handler.js:9-11`）、500（`:32-33`）结构一致。
8. **错误码语义分离**：1004（用户不存在）与 1009（路由不存在）已区分，前端按 code 分支不再误判（`RegisterView.vue:59` 用 1002，语义未受影响）。
9. **前端存储纪律**：`client/src` 零 `localStorage`/`sessionStorage`/`document.cookie` 写入；access token 仅内存（`access-token.ts:1-14`）。
10. **构建配置**：`client/vite.config.ts:21-23` `sourcemap: false`，符合 `security.md` 与 `frontend.md`。

## 九、结论与后续要求

**结论：有条件通过（P0=0 / P1=0 / P2=7）。**

合入条件与后续动作：

1. **可合入**：L3-BPC-REVIEW-002 的 3 个 P1 已由代码、规格、用例三方证据闭环，无 P0 风险。
2. **合入后必须登记并排期**：P2-N1、P2-N2（测试缺口）→ 交给 test-writer；P2-N3、P2-N4（前端测试接线与类型检查）→ 交给 frontend-dev；P2-N5（登录文案）→ backend-dev；P2-N6（T-35 措辞）→ architect；P2-N7 作为部署文档记录项。
3. **architect 动作**：本报告出具后，将 L3-BPC-SPEC-001 状态行（`docs/specs/L3-BPC-SPEC-001-用户注册.md:4`）由「待复评」改为「已评审」，并按 P2-N6 修订 T-35 措辞。
4. **未验证项**（第七章 1–8）建议在预发布环境补齐：生产 `Secure`、日志 `[REDACTED]` 运行时断言、Nginx/Docker 拓扑、真实浏览器双标签、Axios 真实错误链路。
5. 若上述任一 P2 在下一迭代被发现影响可用性或安全，须按 P1 处理并重新评审。
