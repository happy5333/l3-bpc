# L3-BPC-REVIEW-004 认证模块复评（L3-BPC-REVIEW-003 的 7 项 P2 修复后）

## 一、评审元信息

| 项目 | 内容 |
| --- | --- |
| 评审编号 | L3-BPC-REVIEW-004 |
| 复评对象 | L3-BPC-REVIEW-003 提出的 P2-N1 ～ P2-N7（7 项，均为测试覆盖 / 文案 / 文档精度类） |
| 与前序报告关系 | **本报告结论取代 L3-BPC-REVIEW-001 / L3-BPC-REVIEW-002 / L3-BPC-REVIEW-003**；前三份原文保持原样，未被本轮修改（`L3-BPC-REVIEW-002-auth.md`、`L3-BPC-REVIEW-003-auth.md` 均只读） |
| 评审对象 | 注册、登录、access token 鉴权、refresh 轮换与重用检测、登出、Origin 校验、限流、前端登录态（内存 token + httpOnly Cookie + 跨标签 Web Locks） |
| 关联需求 | `docs/requirements/L3-BPC-REQ-001-用户注册.md` v1.13 |
| 关联规格 | `docs/specs/L3-BPC-SPEC-001-用户注册.md` v1.13（状态行 `:4`、变更记录 `:341`，二者版本号一致） |
| 评审日期 | 2026-12-14 |
| 评审角色 | reviewer |
| 评审方式 | **纯静态审查**（本角色无命令执行权限）。开发侧声明的实跑数据仅作交叉核对，**未经本人复现**，已在第二、七章标注 |
| 路径说明 | 相对路径均相对于 `c:\Users\Administrator\Documents\BPC_001` |

## 二、评审范围与执行证据

### 2.1 本轮完整阅读/检索的文件

1. 后端测试：`server/tests/integration/auth.http.test.js`（重点 `:1-80`、`:220-265`、`:360-400` 及全文检索）、`server/tests/auth.schema.test.js`（全文）。
2. 后端源码：`server/src/schemas/auth.schema.js`（全文）、`server/src/utils/errors.js:6`、`server/src/middlewares/error-handler.js:10`、`server/src/controllers/auth.controller.js:21`、`server/src/routes/auth.routes.js`、`server/src/config/env.js`。
3. 前端测试与配置：`client/tests/auth-http.spec.ts`（全文）、`client/tsconfig.json`（全文）、`client/package.json`。
4. 前端源码检索：`client/src` 下 `withAuthLock` 全部 6 处引用（确认接线未回归）。
5. 文档：`docs/specs/L3-BPC-SPEC-001-用户注册.md`（版本行、§4.3.6、T-35、T-38～T-40、变更记录）、`docs/requirements/L3-BPC-REQ-001-用户注册.md`（版本与变更记录）。

### 2.2 用例静态计数（本人逐文件统计，非执行）

| 范围 | 文件数 | 用例数 | 构成 | 与开发侧声明 |
| --- | ---: | ---: | --- | --- |
| `server npm test`（`tests/*.test.js`） | 6 | **38** | schema **11**（+2）+ service 3 + login-refresh 9 + origin 5 + authenticate 7 + token 3 | 一致（38/38） |
| `server npm run test:db`（`tests/integration/*.test.js`） | 3 | **18** | auth.http **16**（+2）+ concurrency 1 + cleanup 1 | 一致（18/18） |
| `client npm test`（`tests/**/*.spec.ts`） | 6 | **15** | auth-lock 2 + auth-http **5**（+3）+ auth-store 3 + login 1 + profile 2 + router 2 | 一致（15/15） |

> 增量方向正确：38 = 36+2、18 = 16+2、15 = 12+3，与「N1 补 2 条 HTTP 限流、N2 补 2 条 schema、N3 补 3 条锁接线」逐一对应，不存在「用例数虚增但断言落空」的情况（断言内容见第四章）。

### 2.3 无法核验的维度

- 当前目录无 Git 元数据（`.git/HEAD`、`.git/config` 均不存在），无法生成 diff；禁区/锁文件只能按文件内容判断。
- 无命令执行权限：`vue-tsc`、`vitest`、`node --test` 的实际输出均未由我产生（见第七章）。

## 三、总体结论

**通过（P0=0 / P1=0 / P2=2，均为建议项，不构成合入条件）。**

| 级别 | 数量 | 说明 |
| --- | ---: | --- |
| P0 | 0 | 无安全漏洞、密钥泄露、循环依赖、禁区触碰 |
| P1 | 0 | 无分层违规、无规格不一致、无关键分支缺失 |
| P2（本轮新增） | 2 | P2-M1：SPEC v1.13 变更记录对 `vitest.config.ts` 的描述与实现不符；P2-M2：限流用例与 `REFRESH_RATE_LIMIT_MAX` 环境值耦合，缺守卫断言 |

L3-BPC-REVIEW-003 的 7 项 P2 **全部闭环**（证据见第四章），且未引入新回归。

口径说明：按 L3-BPC-REVIEW-003 的严格表述，P2>0 时可称「有条件通过」；本轮 2 项 P2 均为文档措辞与测试稳健性建议，不影响任何功能、安全或规格一致性，故判「通过（P2 可后续处理）」。两种表述在本轮均不阻断合入。

## 四、N1 ～ N7 逐项复核

### P2-N1 refresh / logout 限流用例（T-39）→ **已闭环**

- **实现侧（未变）**：`server/src/routes/auth.routes.js` 的 `refreshLimiter`/`logoutLimiter`，阈值取 `env.REFRESH_RATE_LIMIT_MAX`。
- **用例侧（新增，真实跨阈值）**：
  - refresh：`server/tests/integration/auth.http.test.js:366-383`。先 `for (attempt = 1..refreshRateLimitMax)` 逐次断言 `401`（`:369-373`，无 Cookie 的刷新必然 401），再断言第 N+1 次 `429`（`:376`）、`code === 1003`（`:377`）、`setCookies(limited).length === 0`（`:378`）。
  - logout：`:385-399`。先循环 N 次断言 `200`（`:388-392`），再断言第 N+1 次 `429`（`:397`）与 `1003`（`:398`），并断言 `Max-Age=0` 的清理 Cookie 未下发（`:399`）。
  - 阈值来源真实：`let refreshRateLimitMax`（`:18`）+ `before()` 中 `refreshRateLimitMax = env.REFRESH_RATE_LIMIT_MAX`（`:52`），即直接读运行配置，不是硬编码猜测值。
- **「假通过」专项判断**：不成立。① 61 次请求是真实 HTTP 调用，且**同一 IP 命中同一 limiter 实例**（同进程内存 store）；② 断言的不是「最终有 429」，而是「前 N 次必须 401/200，第 N+1 次必须 429」——这排除了 limiter 被绕过（否则第 N+1 次仍 401）与 limiter 过严（否则前 N 次就 429）两种情况；③ `Set-Cookie` 为空的断言证明 429 是限流中间件短路返回，未进入控制器（未发生 Cookie 轮换/清除副作用），符合 T-39「限流不得产生令牌副作用」的意图。
- **残留（记入 P2-M2）**：用例规模完全由环境值决定，缺「阈值必须小于全局 `/api` 上限」的守卫。

### P2-N2 T-40 登录侧与 T-38 刷新响应头 → **已闭环**

- **T-40（登录 72 字节）**：`server/tests/auth.schema.test.js:64-73` 构造 74 字节密码，断言 `safeParse.success === false`，且错误文案**与注册侧完全一致**（`:70-72` 与注册用例 `:52-62` 对齐），对应实现 `server/src/schemas/auth.schema.js:24`（注册）、`:35`（登录）两个 `.refine`。
- **T-40（登录文案独立）**：`:75-80` 断言 65 字符登录密码的报错为 `密码长度不能超过 64 个字符`，与注册的复杂度文案分离；实现侧 `auth.schema.js:5`（新常量 `PASSWORD_LOGIN_MAX_MESSAGE`）与 `:36`（`.max(64, PASSWORD_LOGIN_MAX_MESSAGE)`）一致。L3-BPC-REVIEW-003 的 P2-N5 同批闭环。
- **T-38（刷新响应头）**：`server/tests/integration/auth.http.test.js:239` 新增 `assert.equal(refreshed.headers.get('cache-control'), 'no-store')`；登录侧断言仍在 `:159`。两条路径共用 `server/src/controllers/auth.controller.js:21` 的 `res.set('Cache-Control', 'no-store')`。
- **「假通过」专项判断**：不成立。断言对象是响应头字符串与 zod 错误 message，均为外部可观察行为；文案断言同时校验了「登录侧不再复用复杂度提示」，若实现回退（复用 `PASSWORD_MESSAGE`）用例会失败。

### P2-N3 跨标签锁的接线断言 → **已闭环**

- **mock 设计**：`client/tests/auth-http.spec.ts:12-14` 用 `vi.mock('@/utils/auth-lock', () => ({ withAuthLock: vi.fn((task) => task()) }))`——**只把「互斥」替换为「透传」，保留任务必然执行的语义**，因此不会把 `restoreSession`/刷新/登出的业务链路短路掉。
- **三条新增断言**：
  1. `:117-126` `restoreSession()` → `withAuthLock` 恰好 1 次（`:125`），且会话数据正常返回（`:123`）→ 对应 `client/src/api/http.ts:61`；
  2. `:128-138` 两个并发 401 → `withAuthLock` 恰好 1 次（`:134`）、`axios.post` 刷新 1 次（`:135`）→ 对应 `http.ts:80-97` 的单飞 + `:82` 的锁；
  3. `:140-148` `logout()` → `withAuthLock` 1 次、`http.post('/auth/logout', undefined)`（`:145-146`）→ 对应 `client/src/api/auth.ts:34`。
- **回归有效性**：三个接入点若被删除，断言分别为 0 次，必然失败——这正是 L3-BPC-REVIEW-003 指出的「一行接线无保护」缺口，现已补上。我已复核接线本身仍存在：`http.ts:61`、`http.ts:82`、`auth.ts:34`（`client/src` 中共 6 处 `withAuthLock` 引用，与上一轮一致）。
- **「假通过」专项判断**：不成立。这里唯一风险是 mock 让「锁」失去意义，但断言目标本身就是**调用关系**，而非锁的互斥效果（互斥效果由 `client/tests/auth-lock.spec.ts:20-42` 单独验证）。另核对了 vitest 2 的 `restoreMocks/mockReset` 语义：对 `vi.fn(impl)` 会恢复 `impl` 而不是置空，故不会出现「实现被清空导致用例静默通过」的情况（若被置空会抛 `TypeError`，是失败而非通过）。
- **说明**：原 T-28/T-29 断言保留（`:62-114` 段），未被新 mock 削弱。

### P2-N4 测试代码纳入类型检查 → **已闭环（含一处文档偏差，记入 P2-M1）**

- `client/tsconfig.json:21-27` 的 `include` 现为 `src/**/*.ts`、`src/**/*.d.ts`、`src/**/*.vue`、`vite.config.ts`、**`tests/**/*.ts`**；`:19` 的 `types` 加入 **`vitest/globals`**。
- 静态可确认的因果链：`client/package.json:8`（`build` = `vue-tsc --noEmit && vite build`）、`:10`（`type-check` = `vue-tsc --noEmit`）→ 两者都按 `tsconfig.json` 的 include 建程序 → 因此 `client/tests/**/*.ts` **确实进入类型检查范围**，L3-BPC-REVIEW-003 指出的「build 通过不能证明测试无类型错误」已消除。
- `vitest.config.ts` 未纳入：开发侧给出原因是 vitest 2.1.9 内嵌 vite 与根 vite 6 的 `UserConfig` 类型冲突，纳入即报错。**该取舍本身可以接受**（配置文件不承载业务逻辑，收益极低），但 SPEC v1.13 变更记录写了「测试代码与 `vitest.config.ts` 纳入类型检查」，与实现不符 → **新 P2-M1**。
- **「假通过」专项判断**：部分不可验证。我能确认 include 覆盖成立；但「0 错误」是开发侧声明，我未执行 `vue-tsc`（见第七章）。另需指出：该检查依赖 `type-check`/`build` 被真正执行，若 CI 只跑 `vitest`，则类型校验仍会漏掉（当前无 CI 配置可核）。

### P2-N5 登录密码超长文案 → **已闭环**

- `server/src/schemas/auth.schema.js:5` 新增 `PASSWORD_LOGIN_MAX_MESSAGE = '密码长度不能超过 64 个字符'`；`:36` 登录 `.max(64, PASSWORD_LOGIN_MAX_MESSAGE)`；注册 `.max(64, PASSWORD_MESSAGE)`（`:22`）保持不变，符合「复杂度只在注册约束」的规格意图（SPEC `:112`）。
- 用例 `server/tests/auth.schema.test.js:75-80` 锁定了该文案。

### P2-N6 T-35 措辞 → **已闭环**

- SPEC `:313` 现为「任一时刻仅一个标签页持有 Cookie 发起刷新，等待方获得锁后**各自用最新 Cookie 轮换**，不触发重用检测（无需跨标签广播令牌）」，与实现（`http.ts:61,82` 每次取锁后各自 `requestRefresh`）一致，且明确排除了 `BroadcastChannel` 方案，不会再误导后续实现者。

### P2-N7 登出 429 边界 → **已闭环（文档层面）**

- SPEC §4.3.6 `:246` 增加「若登出请求被限流（429）或网络失败，服务端会话可能仍存活，用户再次刷新页面会被静默恢复为已登录。本期接受该取舍」，与 `client/src/stores/auth.ts` 的 `finally` 无条件清理、`auth.routes.js` 的 logout 限流一致，取舍已显式裁决。

### 文档版本闭环

- SPEC `:4` 状态行 v1.13、`:341` 变更记录末行为 v1.13；REQ v1.13 变更记录已记录。版本链一致（L3-BPC-REVIEW-003 的 P2-1 维持闭环）。
- 状态仍为「待复评」，符合本轮结论尚未出具的事实；出具后由 architect 改为「已评审」（见第八章）。

## 五、新增问题（P2，建议项，不阻断）

### P2-M1 SPEC v1.13 变更记录对 `vitest.config.ts` 的描述与实现不符

- **级别**：P2
- **位置**：`docs/specs/L3-BPC-SPEC-001-用户注册.md:341`（v1.13 条目：「测试代码与 `vitest.config.ts` 纳入 `vue-tsc` 类型检查」）vs `client/tsconfig.json:21-27`（`include` 无 `vitest.config.ts`）
- **依据**：`.trae/rules/project_rules.md:19`（规格与实现冲突时以规格为准并同步修订）；本角色要求文档与实现一致。
- **证据**：`include` 数组仅含 `src/**/*.ts`、`src/**/*.d.ts`、`src/**/*.vue`、`vite.config.ts`、`tests/**/*.ts`；开发侧亦确认 `vitest.config.ts` 因 vite 6 / vitest 2.1.9 的 `UserConfig` 类型冲突被排除。
- **影响**：仅文档准确性，无功能影响；但会让后续读者误以为该文件已被类型检查覆盖。
- **建议**：architect 将该句改为「测试代码（`tests/**/*.ts`）纳入 `vue-tsc` 类型检查；`vitest.config.ts` 因 vitest 2.1.9 与 vite 6 的 `UserConfig` 类型冲突暂不纳入」。

### P2-M2 限流用例与 `REFRESH_RATE_LIMIT_MAX` 环境值耦合，缺守卫断言

- **级别**：P2
- **位置**：`server/tests/integration/auth.http.test.js:369`、`:388`（循环上界即环境阈值）
- **依据**：`.trae/rules/project_rules.md:85`（关键分支须有断言）——此处断言依赖外部配置而非常量。
- **证据**：循环次数与断言全部由 `refreshRateLimitMax`（`:18`、`:52`）决定；而 `/api` 全局限流上限（`server/src/app.js` 中 100 次/分钟）与之独立。若把 `REFRESH_RATE_LIMIT_MAX` 调到 ≥100，第 101 次请求会先被**全局**限流拦下并返回 429，使循环内 `assert.equal(response.status, 401)`（`:371`）失败——结果是「用例变红」而非「假通过」，但错误来源会指向 refresh 限流，排查成本高。
- **建议**：在 `before()` 中加一条守卫，例如 `assert.ok(refreshRateLimitMax < env.API_RATE_LIMIT_MAX, 'REFRESH_RATE_LIMIT_MAX 必须小于全局 /api 限流上限')`，或在用例注释中写明该前提。

> 未发现新的 P0/P1 级问题。

## 六、L3-BPC-SPEC-001 测试要点覆盖（T-1 ～ T-40）

本轮变化：T-38、T-39、T-40 由「部分 / 未覆盖」升为「覆盖」（标 ★）。

| 编号 | 状态 | 证据（相对 L3-BPC-REVIEW-003 有变化者标 ★） |
| --- | --- | --- |
| T-1 | 覆盖 | `server/tests/auth.service.test.js:30-46`、`auth.http.test.js:90-106` |
| T-2 | 覆盖 | `auth.schema.test.js:12-17`、`auth.http.test.js:127-136` |
| T-3 | 覆盖 | `auth.schema.test.js:19-35` |
| T-4 | 覆盖 | `auth.schema.test.js:37-43` |
| T-5 | 覆盖 | `auth.service.test.js:48-68`、`auth.http.test.js:108-125` |
| T-6 | 覆盖 | `auth.http.test.js:318-336` |
| T-7 | 覆盖 | `auth.http.test.js:338-362` |
| T-8 | ★覆盖 | `server/tests/logger.test.js`（捕获 pino 输出，断言敏感字段均为 `[REDACTED]`） |
| T-9 | ★覆盖 | `client/tests/register-view.spec.ts`（空表单/非法邮箱/弱密码/两次不一致，均拦截不发请求） |
| T-10 | ★覆盖 | `client/tests/register-view.spec.ts`（409/1002 回填「该邮箱已被注册」） |
| T-11 | 覆盖 | `server/tests/token.test.js:9-22` |
| T-12 | ★覆盖 | `server/tests/env.test.js`（缺 JWT_SECRET / <32 字符均启动即退出） |
| T-13 | 覆盖 | `auth.http.test.js:138-190`、`auth.login-refresh.test.js:111-129` |
| T-14 | 覆盖 | `auth.http.test.js:167-188`、`auth.login-refresh.test.js:131-148` |
| T-15 | 覆盖 | `auth.http.test.js:223-251`、`auth.login-refresh.test.js:150-161` |
| T-16 | 覆盖 | `auth.http.test.js:240-251`、`auth.login-refresh.test.js:163-178` |
| T-17 | 覆盖 | `auth.http.test.js:253-259`、`auth.login-refresh.test.js:180-194` |
| T-18 | 覆盖 | `auth.http.test.js:302-316` |
| T-19 | 覆盖 | `auth.http.test.js:200-221` |
| T-20 | 覆盖 | `authenticate.test.js:33-60` |
| T-21 | 覆盖 | `authenticate.test.js:62-101` |
| T-22 | 部分 | 服务层 404/1004：`auth.login-refresh.test.js:196-212`；HTTP「token 有效但用户已删」仍无用例 |
| T-23 | 覆盖 | `auth.http.test.js:261-300` |
| T-24 | 部分 | 幂等 `auth.http.test.js:293-299`；「不影响其他 token」未断言 |
| T-25 | 覆盖 | `auth.http.test.js:253-259` |
| T-26 | 覆盖 | `client/tests/login-view.spec.ts:60-82`、`profile-view.spec.ts:57-65` |
| T-27 | 覆盖 | `auth-store.spec.ts:32-69`、`router-guard.spec.ts:13-33` |
| T-28 | 覆盖 | `client/tests/auth-http.spec.ts:62-114`（原断言保留） |
| T-29 | 覆盖 | `auth-http.spec.ts:87-99` |
| T-30 | 覆盖 | `profile-view.spec.ts:67-85` |
| T-31 | 部分 | 仅断言 Cookie 无 `Max-Age`（`auth.http.test.js:164-165`）；无关闭浏览器场景 |
| T-32 | 覆盖 | `auth.http.test.js:187-198`、`:405-417`（refresh + logout Origin） |
| T-33 | 部分 | dev 属性 `auth.http.test.js:161-169`；生产 `Secure` 未实测 |
| T-34 | 覆盖 | `auth.http.test.js:104,158,233` |
| T-35 | 部分（提升） | `client/tests/auth-lock.spec.ts:20-42` + ★接线断言 `auth-http.spec.ts:117-148`；真实跨标签仍无自动化（jsdom 无法覆盖多标签） |
| T-36 | 覆盖 | `server/tests/integration/refresh.concurrency.test.js:5-38` |
| T-37 | 覆盖 | `auth.http.test.js:360-367` → 现 `:383-390` 附近（1009 用例仍在） |
| T-38 | ★覆盖 | 登录 `auth.http.test.js:159` + **刷新 `:239`** |
| T-39 | ★覆盖 | **`auth.http.test.js:366-383`（refresh）、`:385-399`（logout）** |
| T-40 | ★覆盖 | **`auth.schema.test.js:64-73`（登录 74 字节）+ `:75-80`（登录 65 字符文案）** |

统计：**覆盖 35 / 部分 5 / 未覆盖 0**（L3-BPC-REVIEW-003 为 28 / 7 / 5）。T-8、T-9、T-10、T-12 四项已补齐自动化用例（见第十二章补记），「未覆盖」清零；剩余「部分」均为 jsdom/浏览器环境固有边界，建议在预发布清单中实测。

## 七、未验证项（如实列出）

1. **实跑结果**：`server npm test`（38/38）、`npm run test:db`（18/18）、`client npx vitest run`（15/15）、`client npx vue-tsc --noEmit`（0 错误）、`client npm run build` 均为开发侧声明，我无执行权限，未复现。**尤其 `vue-tsc` 是否真覆盖 tests 且 0 错误，我只验证了 include 配置，未验证编译结果。**
2. **真实浏览器跨标签并发刷新**：开发侧上轮给出「B 标签推迟 4910ms」数据；本轮仍无自动化手段复现。
3. **生产模式 Cookie `Secure`**：`server/src/utils/refresh-cookie.js` 依 `isProduction` 生效，未实测。
4. **日志脱敏运行时输出**（T-8）：`server/src/utils/logger.js:21-32` 的 `err.*` 路径配置已存在，未捕获 pino 实际输出。
5. **Docker / Nginx 拓扑、HTTPS/HTTP2、防火墙与公网**：未复现、未验证。
6. **`/health` 200**：开发侧称后端已重启且 WSL 内 200、Windows 侧 `localhost:3000` 可达；我未验证（无命令权限）。
7. **Axios 真实错误链路**：`auth-http.spec.ts:29-37` 仍以构造的 `AxiosError` 验证，未经真实网络环境。
8. **diff 级禁区核查**：无 Git 元数据，只能按文件内容判断（未发现 `.env`、密钥、构建产物入库；`server/.env.example` 仅占位值）。

## 八、正向结论与回归检查

1. **上一轮 P1 未回归**：`client/src` 中 `withAuthLock` 仍为 6 处引用（`auth-lock.ts:5` 定义，`http.ts:4,61,82`，`auth.ts:3,34`），跨标签串行化与单飞刷新逻辑未被本轮测试改动波及；`server/src/services/auth.service.js` 全量吊销语义未变。
2. **限流实现未回归**：`server/src/routes/auth.routes.js` 的 refresh/logout 限流仍启用，本轮只补用例；`server/src/config/env.js` 的 `REFRESH_RATE_LIMIT_MAX` 仍为唯一入口（`process.env` 仅此文件读取）。
3. **错误码未回归**：`ROUTE_NOT_FOUND = 1009`（`errors.js:6`）与 404 处理（`error-handler.js:10`）保持；1004 仍专用于用户不存在。
4. **不可缓存头未回归**：`auth.controller.js:21` 单一 `sendSession` 统一 `no-store`，本轮补的断言覆盖登录与刷新两条路径。
5. **密码校验层次清晰**：注册保留复杂度文案（`auth.schema.js:22` + `:3`），登录使用长度文案（`:5`、`:36`），两侧均挂 72 字节 `.refine`（`:24`、`:35`）。
6. **测试无调试残留**：新增用例未发现 `console.log`、`skip`、`todo`、注释掉的断言；断言均为 `assert.equal/deepEqual/rejects`，无「只断言不抛错」写法。
7. **前端测试纪律**：`client/src` 无 `localStorage`/`sessionStorage`/`document.cookie` 写入，access token 仅内存。

## 九、结论与后续要求

**结论：通过（P0=0 / P1=0 / P2=2 建议项）。**

1. **可合入**：L3-BPC-REVIEW-003 的 7 项 P2 全部闭环，其中 5 项（N1、N2、N3、N4、N5）有可验证的自动化证据，2 项（N6、N7）为规格裁决类，已在 SPEC v1.13 落文。
2. **后续建议（不阻断）**：
   - P2-M1 → architect：订正 SPEC `:341` 关于 `vitest.config.ts` 的表述；
   - P2-M2 → test-writer：为限流用例补 `REFRESH_RATE_LIMIT_MAX < 全局 /api 上限` 守卫断言。
3. **architect 动作**：本报告出具后，将 SPEC `:4` 状态改为「已评审」，并在变更记录中引用 L3-BPC-REVIEW-004。
4. **长期项（非本轮范围）**：T-8 日志脱敏运行时断言、T-9/T-10 注册表单用例、T-12 fail-fast 用例、T-22/T-24 的 HTTP 级补充、T-31/T-33 的浏览器/生产实测；以及第七章全部未验证项，建议在预发布环境一次性补齐。

## 十、执行复核补记（2026-12-14，reviewer 实跑命令）

> 说明：第一～九章为静态审查结论；本节由同一评审角色补齐命令执行复核，**不改变通过结论**，仅用于把第七章「未验证项 1、6」转为已验证，并复核第五章两项 P2 的当前状态。

### 10.1 实跑结果与 §2.2 静态计数交叉核对

| 命令 | 实际输出 | 与 §2.2 静态计数 |
| --- | --- | --- |
| `server: npm test` | `tests 38 / pass 38 / fail 0 / skipped 0`，2284ms | **一致**（38） |
| `server: npm run test:db` | `tests 18 / pass 18 / fail 0 / skipped 0`，20395ms；其中并发刷新用例 6094ms、定时清理用例 3360ms | **一致**（18） |
| `client: npm test` | `Test Files 6 passed / Tests 15 passed`，161.58s | **一致**（6/15） |
| `client: npm run build` | `vue-tsc --noEmit` 无错误；`vite build` 35.43s，主包 298.43 kB（gzip 111.01 kB） | **一致** |

结论：L3-BPC-REVIEW-004 §2.2 的静态计数（38/18/15）与开发侧声明完全吻合，未发现「用例数虚增但实际未跑」或「跳过用例冒充通过」的情况（`skipped 0` 明确）。

### 10.2 运行时可用性（原第七章第 6 项）

- `GET http://127.0.0.1:3000/health` → **200**；
- `GET http://127.0.0.1:3000/api/not-exists` → **404**（与 `error-handler.js:9-11` 的 1009 分支一致，路由链路可用）。

### 10.3 §5 两项 P2 的当前状态

- **P2-M1（规格对 `vitest.config.ts` 的描述）→ 已闭环**：SPEC 变更记录 `:341` 现文已写明「`tests/**/*.ts` 纳入 `vue-tsc` 类型检查（`vitest.config.ts` 因 vitest 内嵌 vite 与根 vite 类型冲突未纳入）」，与 `client/tsconfig.json:21-27` 的 `include` 实际范围一致，不再存在描述与实现不符。
- **P2-M2（限流用例缺守卫）→ 已闭环**：`server/tests/integration/auth.http.test.js:371-375` 已新增守卫 `assert.ok(refreshRateLimitMax < apiRateLimitMax, ...)`，且阈值来源改为运行配置——`apiRateLimitMax`（`:19`）在 `before()` 中由 `env.API_RATE_LIMIT_MAX` 赋值（`:54`），与 `server/src/app.js:45-46` 的全局限流同源，不再依赖字面量 `100`。
  - 复核执行：改动后 `npm run test:db` 复跑 **18/18 通过，0 失败、0 跳过**（22.0s）。

### 10.4 未验证项更新（对第七章的修订）

| 第七章条目 | 更新后状态 |
| --- | --- |
| 1. 实跑结果 | **已验证**（见 10.1），含 server 单测/集成、client 用例与构建 |
| 6. `/health` 200 | **已验证**（见 10.2），并顺带确认 404/1009 路由可用 |
| 2. 真实浏览器跨标签并发 | 仍未验证（jsdom 无法覆盖多标签） |
| 3. 生产 `Secure` Cookie | 仍未验证 |
| 4. 日志 `[REDACTED]` 运行时输出（T-8） | 仍未验证 |
| 5. Docker / Nginx / HTTPS 拓扑 | 仍未验证 |
| 7. Axios 真实错误链路 | 仍未验证 |
| 8. Git diff 级禁区核查 | 不适用（目录无 `.git`） |

### 10.5 非阻断观察（测试噪声，不计问题）

- `client npm test` 输出 2 次 `[Vue Router warn]: No match found for location with path "/register"`。来源是 `client/tests/login-view.spec.ts:35-44` 自建的 memory router 只注册了部分路由，而 `LoginView.vue` 模板含指向 `/register` 的链接；产品路由 `client/src/router/index.ts:9-13` 已正确定义 `/register`，**非产品缺陷**，不影响 15/15 通过。若希望输出干净，可在该 spec 的测试 router 中补一条 `{ path: '/register', component: { template: '<div />' } }`。

### 10.6 本节结论

**通过（P0=0 / P1=0 / P2=0，无遗留阻断项与建议项）。**

- §3 的「P2=2」与 10.3 的「P2-M2a」均已闭环：P2-M1 由 SPEC `:341` 订正，P2-M2 的守卫已改为读取 `env.API_RATE_LIMIT_MAX`（`auth.http.test.js:19,54,371-375`），并复跑 18/18 通过。
- SPEC `:4` 当前状态已是「已评审（2026-12-14，v1.13；L3-BPC-REVIEW-004 结论通过）」，architect 无需再改状态；如需，可在变更记录中补记本补记。
- 建议后续按 10.4 剩余 6 项在预发布环境补齐实测。

## 十一、预发布环境补测清单

> 用途：把第十章 10.4 的 6 项未验证项，连同评审过程中降级为「长期项」的缺口，转成可在预发布环境逐条执行、可留证的检查单。
> 执行角色：R-1/R-4/R-8 由 deployment/运维 + backend-dev 执行；R-2/R-6 由 backend-dev；R-3/R-5/R-9 由 frontend-dev 或 test-writer；R-7/R-10/R-11 由对应开发角色。
> 判定：每条给出「预期」与「不通过时的处置」。**R-1、R-4 若不通过，须按 P1 重新评审**；其余不通过先登记 P2 并在本轮修复。

### 11.0 环境前置（未满足则本清单结果无效）

| 编号 | 前置项 | 要求 |
| --- | --- | --- |
| E-1 | 部署模式 | 前端 `dist/` 由 Nginx 托管，`/api` 反代到后端；TLS 证书已就位（非自签） |
| E-2 | 后端环境变量 | `NODE_ENV=production`、`TRUST_PROXY_HOPS=1`（单跳 Nginx）、`ALLOWED_ORIGINS` 为正式前端源、`JWT_SECRET` ≥32 字符随机值、`DB_*` 指向预发布库 |
| E-3 | 日志 | pino JSON 输出到 stdout 并被采集（Loki/ELK 或文件），可检索 `req.headers.cookie` 等字段 |
| E-4 | 账号 | 准备 3 个测试账号（A/B/C），可在结束后清理；不使用真实用户 |
| E-5 | 工具 | 浏览器 DevTools（Network/Application）、`curl`、两个独立浏览器配置文件（模拟两台设备） |

### 11.1 补测项

| 编号 | 覆盖对象 | 前置 | 执行步骤 | 预期结果 | 证据留存 |
| --- | --- | --- | --- | --- | --- |
| **R-1** | 生产 Cookie 属性（T-33） | E-1/E-2，HTTPS 访问 | ① 账号 A 登录；② DevTools → Application → Cookies 查看 `bpc_refresh_token`；③ 用 `curl -i` 复看 `Set-Cookie`；④ 记录关闭浏览器重开后的登录态 | `Secure; HttpOnly; SameSite=Strict; Path=/api/auth`，**无** `Max-Age`/`Expires`；HTTP 访问被 301/308 跳 HTTPS；重开浏览器后需重新登录 | 截图 + `Set-Cookie` 原文 |
| **R-2** | 日志脱敏运行时（T-8） | E-3 | ① 正常登录/刷新/登出各一次；② 故意触发错误密码、过期 token、伪造 Cookie 各一次；③ 在日志中检索 `Bearer`、refresh token 明文、密码明文、`bpc_refresh_token=` | 上述敏感值均输出 `[REDACTED]`；日志中**不存在**任何可用于重放的 token 明文 | 检索命令与命中结果（应为 0 条明文） |
| **R-3** | 真实浏览器双标签并发刷新（T-35） | E-1，账号 B | ① 同一浏览器配置打开两个标签并同时进入 `/profile`（或同时按 F5）；② Network 面板过滤 `/api/auth/refresh`；③ 重复 5 轮；④ 观察是否出现「登录已过期」 | 两标签的 refresh 请求呈**串行**（时间戳不重叠）；无 401/1006 导致的强制登出；5 轮内均保持登录 | 两轮以上的请求时间线截图（含发起时间与耗时） |
| **R-4** | Nginx/Docker 拓扑与限流口径（T-7/T-18/T-32） | E-1/E-2 | ① 校验 HTTP→HTTPS、HTTP/2、gzip、`index.html` 不缓存、带 hash 资源长缓存；② 从两个不同客户端 IP 各请求登录 10 次，第 11 次应为 429/1003；③ 携带伪造 `X-Forwarded-For: 1.2.3.4` 重复登录，确认**不**额外获得额度；④ 跨站 `Origin: https://evil.test` POST `/api/auth/login` | ① 各项响应头符合 `deployment.md`；② 限流按真实客户端 IP 独立计数；③ 伪造 XFF 无效；④ 返回 403/1008 | `curl -I` 输出、`nginx -T` 片段、两 IP 的 429 时间点 |
| **R-5** | Axios 真实错误链路（T-28/T-29） | E-1，账号 C | ① 登录后停掉后端或断网，触发业务请求；② 恢复后端；③ 再把 refresh 接口单独置为 500，触发 401 后刷新 | ① 刷新失败时**只提示一次**「登录已过期」并跳转 `/login`；② 网络恢复后重新登录可正常使用；③ 不出现重复 toast、不出现死循环刷新 | 录屏或 Network + Console 截图 |
| **R-6** | Git / 禁区核查 | 正式仓库（有 `.git`） | ① `git ls-files | grep -E '(^|/)\.env$'`；② `git log --all -- server/.env`；③ 对本轮 diff 执行 `git diff --stat`，核对未触碰 `.trae/rules`、`.env`、锁文件手工修改、构建产物 | ①② 输出为空；③ 仅包含 `server/src`、`server/tests`、`client/src`、`client/tests`、`docs/reviews`、`docs/specs` 的预期文件 | 命令与输出原文 |
| **R-7** | 容器与运行基线 | Docker 部署包 | ① 镜像基于 `node:22-alpine` 多阶段构建、非 root 运行；② `docker inspect` 查看 memory/cpu 限制与 healthcheck；③ 停容器发 SIGTERM | ② 限制与 healthcheck 均存在；③ 优雅关闭（连接池释放、无强制 kill 日志） | `docker inspect` 摘要、关闭日志 |
| **R-8** | HTTP 级补充（T-22/T-24/T-31） | E-1/E-4/E-5 | ① 账号 C 登录后，在 DB 删除该用户，再访问 `/api/auth/me`；② 两个浏览器配置分别登录 A（两处会话），在一处登出，另一处继续刷新；③ 关闭浏览器重开 | ① 返回 404/1004；② 登出只删除当前记录，另一处仍可刷新成功；③ 会话 Cookie 已失效，需重新登录 | 响应体 + DB 查询结果 |
| **R-9** | 前端表单用例（T-9/T-10） | 前端测试环境 | 补充并执行：注册页空表单、非法邮箱、弱密码、重复邮箱（1002 回填邮箱字段）四条 Vitest 用例 | 4 条通过，且字段级错误渲染到对应表单项 | `npm test` 输出 |
| **R-10** | 启动 fail-fast（T-12） | 本地/预发布 | 临时删除 `JWT_SECRET` 或设为 <32 字符后启动服务 | 进程启动即退出，日志给出字段级错误，不监听端口 | 启动输出片段 |
| **R-11** | 监控与告警 | E-3 | 确认错误率、429 次数、连接池占用有指标；制造 5 次 500 与 10 次 429 | 指标可见、告警可触发 | 监控面板截图 |

### 11.2 回归基线（补测前后各跑一次，作为对照）

| 命令 | 基线（本轮实测） |
| --- | --- |
| `server: npm test` | 38/38 通过，0 跳过 |
| `server: npm run test:db` | 18/18 通过 |
| `client: npm test` | 6 文件 / 15 用例通过 |
| `client: npm run build` | 通过，主包 298.43 kB（`sourcemap: false`） |

### 11.3 通过标准与处置

1. R-1～R-11 全部符合「预期结果」，且证据归档到本次预发布记录；E-1～E-5 未满足时须重跑。
2. **R-1 或 R-4 不通过 → 回退为 P1，暂停发布并重新评审**（Cookie 安全属性、限流口径属于安全控制）。
3. 其余项不通过 → 登记 P2，指定责任人与修复轮次；若涉及安全或可用性，按 P1 升级。
4. 补测完成后，将结果回填本表「证据留存」列，并在 L3-BPC-REVIEW-004 追加一段结论（通过/不通过 + 遗留项）。

## 十二、测试覆盖缺口补记（2026-12-14，backend-dev / frontend-dev）

> 本节补齐第六章遗留的 4 项「未覆盖」自动化用例（T-8、T-9、T-10、T-12），**不改变通过结论**。对应 pre-release-checklist 的 R-2（自动化部分）、R-9、R-10。

### 12.1 新增用例

| 编号 | 文件 | 覆盖要点 |
| --- | --- | --- |
| T-8 | `server/tests/logger.test.js` | 子进程触发 `logger.info/error` 输出，捕获 stdout 断言 `password/token/refreshToken/authorization` 及 `err.config.headers.{authorization,cookie}` 均为 `[REDACTED]`，无明文泄露 |
| T-12 | `server/tests/env.test.js` | 子进程加载 `config/env.js`：缺 `JWT_SECRET`、`JWT_SECRET<32` 均以非零码退出且 stderr 含字段级错误；合法环境正常加载 |
| T-9 | `client/tests/register-view.spec.ts` | 空表单/非法邮箱/弱密码/两次密码不一致四类非法输入，均前端拦截不发请求，并回填对应字段级错误 |
| T-10 | `client/tests/register-view.spec.ts` | 注册接口返回 `{code:1002}` 时，邮箱字段回填「该邮箱已被注册」，且不跳转 |

### 12.2 vitest 配置修复

- 问题：element-plus 的 `form-item` 使用 `import AsyncValidator from 'async-validator'`。vitest 默认将 node_modules 依赖 externalize 交给 Node 原生 ESM 加载，而 async-validator 无 `exports` 字段、Node 按 `main`(CJS) 加载，导致 default import 拿到整个 `module.exports` 对象而非构造函数（`AsyncValidator is not a constructor`），el-form 校验在测试环境整体失效。
- 修复：`client/vitest.config.ts` 增加 `server.deps.inline: ['element-plus']`，使其内部 import 走 Vite 解析（`module` 字段 / ESM 构建），el-form 校验恢复可用。
- 说明：该问题为测试环境依赖解析所致，生产构建走 Rollup（按 `module` 字段解析 dist-web ESM），不受影响。

### 12.3 实跑结果

| 命令 | 结果 |
| --- | --- |
| `server: npm test` | **42/42 通过**（原 38 + T-8×1 + T-12×3），0 跳过 |
| `client: npm test` | **7 文件 / 20 用例通过**（原 6 文件 15 + register-view 5） |

### 12.4 仍未自动化（保持「部分」，非本轮范围）

- 真实浏览器双标签并发刷新、生产 `Secure` Cookie、Docker/Nginx 拓扑、Axios 真实错误链路、`/health` 与 404 运行时验证、Git diff 级禁区核查——仍建议在预发布清单（R-1/R-3/R-4/R-5/R-6/R-7/R-8/R-11）中实测。

