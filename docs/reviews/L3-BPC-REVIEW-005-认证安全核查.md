# L3-BPC-REVIEW-005 认证与 JWT 鉴权安全核查

## 一、核查元信息

| 项目 | 内容 |
| --- | --- |
| 核查编号 | L3-BPC-REVIEW-005 |
| 核查对象 | 登录签发 → access token 校验 → refresh 轮换 → 登出 全链路，含 Cookie 与前端登录态 |
| 关联需求 / 规格 | `docs/requirements/L3-BPC-REQ-001-用户注册.md` v1.13、`docs/specs/L3-BPC-SPEC-001-用户注册.md` v1.14 |
| 核查日期 | 2026-12-18 |
| 核查方式 | **静态审查**（逐文件阅读源码与既有测试），未执行渗透测试或改动代码 |
| 结论 | **P0=0 / P1=0 / P2=0（4 项全部闭环）/ P3=8（P3-9 已闭环）**；加固记录见第八、九章，残留 P3 项不阻断交付 |

P1-1 属加固项而非已可利用漏洞（需攻击者掌握大量出口 IP），是否本期修复由产品裁决。

## 二、核查范围

| 层 | 文件 |
| --- | --- |
| 鉴权中间件 | `server/src/middlewares/authenticate.js`（全文） |
| 令牌工具 | `server/src/utils/token.js`（全文）、`server/src/utils/password.js`（全文） |
| 配置 | `server/src/config/env.js`（全文） |
| 路由与限流 | `server/src/routes/auth.routes.js`（全文）、`server/src/app.js`（全文） |
| 控制器 | `server/src/controllers/auth.controller.js`（全文） |
| 服务层 | `server/src/services/auth.service.js`（全文） |
| 数据层 | `server/src/repositories/refresh-token.repository.js`（全文）、`user.repository.js`（全文） |
| Cookie / CSRF | `server/src/utils/refresh-cookie.js`（全文）、`middlewares/origin-check.js`（全文） |
| 错误处理 | `server/src/middlewares/error-handler.js`（全文）、`middlewares/validate.js`（全文） |
| 入参校验 | `server/src/schemas/auth.schema.js`（全文） |
| 前端 | `client/src/api/http.ts`、`utils/access-token.ts`、`stores/auth.ts`（全文） |
| 既有测试 | `server/tests/authenticate.test.js`（全文） |

## 三、问题清单

### P1-1 登录缺少账号维度的失败节流，可被分布式密码喷洒 —— **已闭环（v1.17，见 §9.1）**

- **证据**：`server/src/routes/auth.routes.js:33-36` 仅按 IP 建 `loginLimiter`（15 分钟 10 次）；`server/src/app.js:42-56` 全局 `/api` 仅 100 次/分钟按 IP。全库检索无按邮箱/账号计数的失败计数、无递增延迟、无锁定。
- **影响**：攻击者用 N 个出口 IP 对同一账号做低速率尝试，每个 IP 都不触发 10 次上限，可绕过现有全部限流。对单一高价值账号，攻击成本仅为代理 IP 成本。
- **说明**：现有实现已用 `DUMMY_PASSWORD_HASH`（`auth.service.js:4,71-74`）抹平「账号是否存在」的时间差，说明设计上已考虑枚举，但未考虑「定向爆破」。
- **建议**：增加以 `sha256(email)` 为键的第二维计数器（如 10 次/15 分钟，成功即清零），超限同样返回 `401/1005`（避免变成新的账号存在性信标），并在达到阈值后对同一账号强制递增延迟。

### P2-1 access token 无吊销能力，密码重置 / 删号后仍有效至过期 —— **已闭环（v1.17，见 §9.2）**

- **证据**：`server/src/middlewares/authenticate.js:14-28` 只做签名与载荷校验，不查库、无版本号；`auth.service.js:134-142` 的 `getProfile` 才用 `404/1004` 兜底。
- **影响**：用户被删除后，其 token 在 `exp` 前仍通过中间件，任何未自行复核用户存在性的新接口都会以「幽灵用户」身份执行。对即将开发的 L3-BPC-REQ-002 尤为关键：FR-9 要求重置密码后吊销全部 refresh token，但攻击者若已窃取 access token，仍可继续调用业务接口最长 15 分钟，与「会话已全部失效」的对外承诺存在落差。
- **建议**：`users` 表增加 `token_version`（或 `password_changed_at`），签发时写入 payload，校验时与库值比对；或在本期维持现状，但把「access token 最长 15 分钟窗口」写进 L3-BPC-REQ-002 的验收口径。

### P2-2 JWT 无 `typ` / `aud` 隔离，多用途令牌存在混用风险 —— **已闭环（v1.17，见 §9.3）**

- **证据**：`server/src/utils/token.js:4-12` 仅写入 `sub`/`email`/`iat`/`exp`，未声明令牌类型；`authenticate.js:15` 校验时也不检查用途。
- **影响**：本期只有一种 JWT，暂无实际风险。但若 L3-BPC-REQ-002 的重置令牌也用 `JWT_SECRET` 签发且载荷含 `sub`/`email`，重置令牌即可直接当 access token 使用（反向亦然）。
- **建议**：L3-BPC-REQ-002 明确重置令牌走独立随机串（已写入 L3-BPC-REQ-002 A-2），并在此处补 `typ: 'access'` 校验，形成长期隔离。

### P2-3 `ALLOWED_ORIGINS` 默认值包含开发源，生产漏配即放行 —— **已闭环（v1.16，见 §8.1）**

- **证据**：`server/src/config/env.js:20-22` 默认值为 `http://localhost:5173,http://127.0.0.1:5173`，且无生产环境强制必填校验。
- **影响**：生产环境忘记覆盖该变量时，来自本机开发服务的 Origin 被列入白名单。实际可利用性低（需攻击者控制受害者本机），但属配置基线缺陷。
- **建议**：`isProduction` 时若 `ALLOWED_ORIGINS` 为空则启动失败，与 `JWT_SECRET` 的 fail-fast 口径一致。

### P2-4 `TRUST_PROXY_HOPS` 默认 0，反向代理后限流退化为全站共享 —— **已闭环（v1.16，见 §8.2）**

- **证据**：`server/src/config/env.js:19` 默认 0；`server/src/app.js:15-17` 为 0 时不设置 `trust proxy`，`req.ip` 即为代理 IP。
- **影响**：部署在 Nginx 后未配 E-2 时，全部用户共用一个限流桶——正常用户会集体触发 429（可用性问题），且攻击者只需打满该共享桶即可让所有人无法登录（低成本的拒绝服务）。
- **建议**：生产环境启动时若 `TRUST_PROXY_HOPS===0` 输出 error 级日志或直接退出。

### P3 级（不影响当前安全性，建议后续收敛）

| 编号 | 问题 | 证据 | 说明 |
| --- | --- | --- | --- |
| P3-1 | `sub` 转数字未校验安全整数 | `authenticate.js:21,27` | 正则 `^[1-9]\d*$` 允许超过 2^53 的字符串，`Number()` 会丢精度（如 `18446744073709551617` → `18446744073709552000`）。需伪造签名才可利用，改为 `Number.isSafeInteger` 即可 |
| P3-2 | `next()` 写在 `try` 块内 | `authenticate.js:14-31` | Express 4 在 `Layer`/`Route.dispatch` 内已有 try/catch 兜住下游同步异常，当前不可利用；但该写法存在「下游异常被误报为 401」与二次 `next()` 的语义风险，建议把 `next()` 移到 `try` 之外 |
| P3-3 | `JWT_SECRET` 仅校验长度 ≥32 | `env.js:29` | 无熵值检测、无 `kid` 多密钥、无轮换流程；运维可用低熵长串通过校验 |
| P3-4 | 登出后 access token 仍有效 | `authenticate.js`（无黑名单）、`auth.service.js:144-151` | 已由 SPEC §3.6.3 显式声明为取舍（≤15 分钟）；如引入 `jti` 黑名单需额外存储 |
| P3-5 | Bearer 方案名大小写敏感 | `authenticate.js:9` | `bearer xxx` 被拒，与 RFC 7235「scheme 不区分大小写」不符；兼容性问题，非安全缺陷 |
| P3-6 | `/api/auth/me` 未设 `Cache-Control: no-store` | `auth.controller.js:57-73` | 按 RFC 7234，带 `Authorization` 的响应默认不被共享缓存存储，风险低；与 SPEC 中「含令牌响应不缓存」的口径可对齐 |
| P3-7 | 注册 `409` 可枚举邮箱 | `auth.service.js:61-63` | 与 L3-BPC-REQ-002「不区分账号存在性」的严格口径不一致；注册限流 10 次/小时部分缓解，属既有取舍，建议在文档中显式并列说明 |
| P3-8 | refresh token 无设备绑定 | `auth.service.js:83-132` | 未绑定 UA/IP，属既有取舍（绑定会破坏移动网络切换场景），记录即可 |
| P3-9 | 载荷校验未要求 `exp` 必须存在 | `authenticate.js:17-25` | 实测「正确密钥 + 无 exp」的 token 被放行（永不过期）。需持有密钥才可利用，且签发侧恒带 `expiresIn`；建议补 1 行拒绝分支，属纵深防御（详见 §7.6）。**已修复（v1.16，见 §8.3）** |

## 四、已确认无问题的控制点

| 控制点 | 证据 | 说明 |
| --- | --- | --- |
| 算法混淆防护 | `authenticate.js:15` `algorithms: ['HS256']` | 测试覆盖 HS512、`none`、`None/NONE/nOnE`（`authenticate.test.js:62-101`） |
| 过期校验 | `jwt.verify` 默认校验 `exp` | `expiresIn` 由 `env.JWT_EXPIRES_IN` 默认 900（`env.js:30`），负 `expiresIn` 用例见 `authenticate.test.js:48-52` |
| 载荷结构校验 | `authenticate.js:17-25` | `sub` 正整数、`email` 为字符串，测试覆盖 `0/-1/abc/1.5/缺失 email`（`:118-137`） |
| 失败响应不区分原因 | `authenticate.js:10,30` | 缺失 / 非法 / 过期统一 `401/1007`，无细节泄露 |
| Authorization 严格两段式 | `authenticate.js:6,9` | 多余分段、空 token 均拒绝（`:103-116`） |
| 凭据不进浏览器存储 | `client/src/utils/access-token.ts:1-14` | access token 仅模块内存变量，无 localStorage/sessionStorage 调用 |
| refresh Cookie 属性 | `refresh-cookie.js:7-12` | `HttpOnly`、`SameSite=Strict`、`Path=/api/auth`、生产 `Secure`；会话 Cookie 无 `Max-Age` |
| 响应不缓存 | `auth.controller.js:21` | 登录 / 刷新 / 注册响应均 `Cache-Control: no-store` |
| CSRF 纵深防御 | `origin-check.js:14-28`、`app.js:58` | `/api/auth` 写请求校验 Origin，跨站 `403/1008`；Cookie 本身 `SameSite=Strict` |
| SQL 注入 | `user.repository.js`、`refresh-token.repository.js` | 全部 `execute(sql, params)` 参数化，无字符串拼接 |
| 请求体白名单 | `auth.schema.js:28,38` `.strict()` | 未知字段直接拒绝，避免批量赋值 / 原型污染 |
| 密码存储 | `password.js:4` | bcrypt cost 12；明文不入库 |
| 登录时序枚举 | `auth.service.js:4,71-74` | 账号不存在时仍以 dummy hash 执行一次 bcrypt |
| 刷新轮换原子性 | `auth.service.js:88-123`、`refresh-token.repository.js:52-59` | 事务 + 用户行锁 + 条件 UPDATE 消费，并发仅一次成功；重用即全量吊销 |
| 错误不泄露内部信息 | `error-handler.js:32-33` | 未预期异常统一 `500/5000`，堆栈只进日志 |
| 安全响应头 / 体积限制 | `app.js:13,19-20` | `x-powered-by` 关闭、`helmet()`、JSON 10kb 上限 |
| 前端重试循环防护 | `client/src/api/http.ts:50-57,106,121` | 刷新走裸 axios 绕开拦截器，`_retry` 标记防无限重放，失败提示单飞一次 |

## 五、未验证项

1. 未做运行时渗透验证（未发送真实恶意请求验证 429/403 的实际触发）。
2. 未验证生产环境 `Secure` 属性、真实代理链下 `req.ip` 的取值（依赖 pre-release-checklist R-1 / R-4）。
3. 未验证 `jsonwebtoken` 底层签名比较是否为恒定时间（依赖 `jws` 实现，未做计时实验）。

## 六、结论与建议处置

- 无 P0，无「当前可被直接利用」的高危漏洞；认证主链路的核心控制（算法白名单、短 TTL、轮换 + 重用检测、Cookie 隔离、参数化 SQL）均已落实且有测试覆盖。
- 建议处置顺序：
  1. P1-1 账号维度节流——建议与 L3-BPC-REQ-002 同批实现（找回密码接口同样需要账号维度节流）。
  2. P2-1 `token_version`——L3-BPC-REQ-002 的「重置后全部会话失效」若要求更强语义，需在本期一并落地，否则请把 15 分钟窗口写入验收口径。
  3. P2-2 / P2-3 / P2-4——配置与令牌隔离加固，可在 L3-BPC-REQ-002 的 SPEC 中一并定义。
  4. P3 各项按需收敛，不阻断交付。

## 七、六类经典 JWT 攻击逐项核验（运行时探针实测）

### 7.0 探针方法

在真实 `createAuthenticate` 中间件上直接注入构造的 token，观察回调结果（`ACCEPT` / `REJECT`），共 7 组。探针文件在系统临时目录内生成、运行后立即删除，未进入工作区。探针使用的密钥为本地假值，与 `.env` 无关。

实测输出：

```json
{
  "1.alg=none(无签名)":          { "result": "REJECT(401/1007)", "auth": null },
  "2.alg=none(带假签名)":        { "result": "REJECT(401/1007)", "auth": null },
  "3.alg=RS256(公钥当HMAC密钥)": { "result": "REJECT(401/1007)", "auth": null },
  "4.kid/jku注入(合法签名)":     { "result": "ACCEPT", "auth": { "userId": 1, "email": "a@b.c" } },
  "5.HS256无exp":                { "result": "ACCEPT", "auth": { "userId": 1, "email": "a@b.c" } },
  "6.HS256已过期":               { "result": "REJECT(401/1007)", "auth": null },
  "7.HS256错误密钥":             { "result": "REJECT(401/1007)", "auth": null }
}
```

### 7.1 None 算法攻击 —— **已防护**

- 机制：`authenticate.js:15` 显式 `algorithms: ['HS256']`，jsonwebtoken 在算法不匹配时直接抛错，不进入签名比对；`jwt.sign` 侧固定 `algorithm: 'HS256'`（`token.js:7`）。
- 实测：无签名形式（`header.payload.`）与带假签名形式均 `REJECT(401/1007)`。
- 补充：`account` 到底层 `jws` 的该修复（CHANGELOG：「`jwt.verify` now requires an `algorithm` parameter」）已由依赖版本 `jsonwebtoken ^9.0.3` 提供。
- 处置：**无需改动**。既有回归用例 `authenticate.test.js:62-101` 已覆盖 `none` 与 `None/NONE/nOnE` 大小写变体。

### 7.2 算法混淆（RS256/HS256 混用）—— **不成立（架构上无此面）**

- 全库检索 `RS256|RS384|ES256|publicKey|privateKey` 在 `server/src` 下**零命中**：系统只做对称 HMAC，不存在公私钥对，也没有「用公钥当 HMAC 密钥」的对象。
- 即便伪造 `alg=RS256` 的 token，实测 `REJECT(401/1007)`。
- 处置：**无需改动**。风险提示：后续若引入第三方单点登录或 JWT 校验外部令牌，必须保持 `algorithms` 显式白名单，禁止从 token header 取 `alg` 动态决定校验方式。

### 7.3 弱密钥爆破 —— **当前配置合格，但校验只查长度**

- `env.js:29` 仅约束 `JWT_SECRET` 长度 ≥32，不校验熵值，故 `aaaaaaaa...`（32 个 a）这类低熵长串可通过校验。
- 实测当前部署值（不输出内容，仅统计特征）：`len=64`、`distinct=16`、非弱口令字典词、非单一字符重复。该分布与「32 字节随机数的 64 位十六进制表示」一致（约 256 bit 熵），爆破不可行。
- 处置：**当前无需改动**；建议后续在 `env.js` 增加低熵拒绝（如要求 ≥16 种不同字符或直接校验 base64/hex 随机串），并把生成命令写入部署文档。

### 7.4 头部参数注入（kid / jku / x5u）—— **已防护（参数完全惰性）**

- 全库检索 `kid|jku|jwk|x5u|x5c` 在 `server/src` 下**零命中**：校验时密钥固定取自 `env.JWT_SECRET`，不根据 header 选择或用远程加载密钥。
- 实测：在 header 中注入 `kid="../../etc/passwd"`、`jku="https://evil.test/jwks.json"`、`x5u="https://evil.test/cert.pem"` 并附**正确签名**时，token 被接受且解析结果与未注入完全一致——证明这些字段被彻底忽略，既不参与密钥选择，也不可能触发文件读取或外连（无 SSRF 面）。
- 处置：**无需改动**。注意：这里的 `ACCEPT` 是正确行为（签名本身合法），不代表注入生效。

### 7.5 敏感信息泄露（Payload 明文可解）—— **风险可控，载荷已最小化**

- `token.js:6` 仅写入 `email`，`subject` 写入 `sub`，`expiresIn` 写入 `exp`，`iat` 由库自动补齐。**不含**密码、哈希、角色、权限、手机号等任何敏感或授权判断依据（系统当前无 RBAC）。
- 泄露面控制：token 只经 `Authorization` 头传输（HTTPS），前端仅存内存（`access-token.ts:1-14`），不进 URL、不进 localStorage/sessionStorage；日志侧此前已完成 `authorization`/`token` 字段脱敏。
- 残留：`email` 属 PII，持有 token 者可直接解码；但同一邮箱本就在 `/api/auth/me` 响应中返回，无额外增量泄露。
- 处置：**无需改动**；后续若新增 `role`/`tenant` 等字段，需明确「payload 公开可见」这一前提，敏感值一律只放 `sub` 由服务端查库。

### 7.6 过期校验缺失（exp / nbf）—— **exp 已校验，但「无 exp」的 token 会被放行（新增 P3-9）**

- `jwt.verify` 默认校验 `exp`：实测过期 token `REJECT(401/1007)`；`nbf` 同样由库默认校验（代码未设 `ignoreExpiration` / `ignoreNotBefore`，检索零命中）。
- **缺口**：`authenticate.js:17-25` 的载荷校验只检查 `sub` 与 `email`，**未要求 `exp` 必须存在**。实测一个用正确密钥签发、但完全不带 `exp` 的 token 被 `ACCEPT`，即该 token 永不过期。
- 可利用性：需先持有 `JWT_SECRET` 才能签发此类 token，当前**不可被外部利用**；且 `createTokenSigner`（`token.js:4-12`）始终传入 `expiresIn = env.JWT_EXPIRES_IN`（正整数，不可为空），生产代码路径不会产生无 `exp` 的 token。
- 处置：**建议修复（P3-9，1 行）**——在载荷校验中增加 `typeof payload.exp !== 'number'` 的拒绝分支。价值在于「密钥一旦泄露，攻击者无法顺带获得永久令牌」，属纵深防御。

### 7.7 小结

| 攻击类型 | 结论 | 是否需要改动 |
| --- | --- | --- |
| None 算法 | 已拦截（含大小写变体） | 否 |
| 算法混淆 | 无公私钥面，且白名单拦截 | 否 |
| 弱密钥爆破 | 现网密钥熵充足；校验仅查长度 | 建议（加固，非阻断） |
| kid/jku 注入 | 参数惰性，无密钥选择/SSRF 面 | 否 |
| Payload 泄露 | 载荷最小化，传输与存储面已收敛 | 否 |
| 过期校验 | exp/nbf 已校验；缺「exp 必需」断言 | 建议（P3-9，1 行） |

## 八、加固落地记录（2026-12-18）

本轮按用户确认的方案，对 P3-9、P2-3、P2-4 三项一并加固。无接口契约变化，无错误码新增。

### 8.1 P2-3：生产环境必须显式配置 `ALLOWED_ORIGINS`

- 实现：`server/src/config/env.js:35-63` 新增 `checkProductionExplicit`，以 `superRefine` 挂在原 schema 之后。
- 行为：`NODE_ENV=production` 时，`process.env.ALLOWED_ORIGINS` 缺失或空白 → 启动失败；已配置但含 `*` → 同样启动失败。`development` / `test` 不受影响，仍使用本地默认值，避免破坏本地联调。
- 依据：避免生产漏配时静默退回 `http://localhost:5173` 白名单（原 P2-3 场景）。

### 8.2 P2-4：生产环境必须显式配置 `TRUST_PROXY_HOPS`

- 实现：同上函数的第二段校验。
- 行为：`NODE_ENV=production` 且未配置该变量 → 启动失败，报错文案明确「无反向代理时显式填 0」，强制运维做一次显式判断，而不是沿用默认 0 造成全部客户端共用一个限流桶。
- 影响：部署侧需确认 E-2 中的变量齐全；当前 `server/.env` 为 `NODE_ENV=development`，不受影响，且该文件属禁区未改动。

### 8.3 P3-9：access token 必须携带 `exp`

- 实现：`server/src/middlewares/authenticate.js:17-26` 在载荷校验中加入 `typeof payload.exp !== 'number'` 拒绝分支，并注释说明「jsonwebtoken 只在 exp 存在时校验」。
- 影响面：签发侧 `createTokenSigner` 恒传 `expiresIn = env.JWT_EXPIRES_IN`（正整数），正常链路无感；仅拦截「持密钥但不带 exp」的永不过期令牌。

### 8.4 测试与实跑结果

| 文件 | 新增用例 | 结果 |
| --- | --- | --- |
| `server/tests/authenticate.test.js` | 缺少 `exp` 的 token → `401/1007`（并断言 `jwt.decode(token).exp === undefined`） | 通过 |
| `server/tests/env.test.js` | 生产缺 `ALLOWED_ORIGINS` → 启动失败；生产缺 `TRUST_PROXY_HOPS` → 启动失败；两者齐备 → 正常加载、`*` → 启动失败 | 通过 |

执行：`node --test tests/env.test.js tests/authenticate.test.js` → **14 / 14 通过**，0 失败。

**关于全量 `npm test` 的说明（重要，避免误判）**：同日执行 `npm test` 出现 8 个失败，全部集中在 `server/tests/auth.login-refresh.test.js`，错误为 `userRepository.findAuthAccountByEmail is not a function` 与 `service.getProfile is not a function`。排查结论：该文件对应的实现侧正在并行改造（`auth.service.js` 已改用 `findAuthAccountByEmail`、`getProfile` 迁至 `server/src/services/profile.service.js`、并引入 `tenantId` / 账号状态 / 登录审计），其测试 mock 尚未同步。**与本次三项加固无交集**：本次只改 `authenticate.js`、`env.js` 与两个对应测试文件，未触碰上述实现与用例。该 8 项需由该改造的负责人补齐 mock 后回归。

### 8.5 文档同步

- `docs/specs/L3-BPC-SPEC-001-用户注册.md` 升至 **v1.16**（状态行、§3.5 中间件要求、§3.7 第 4 条、§五 第 20 条、§八 变更记录）。

### 8.6 仍未处置

| 编号 | 问题 | 建议时机 |
| --- | --- | --- |
| P1-1 | 登录缺少账号维度节流，可被分布式密码喷洒 | 随 L3-BPC-REQ-002 一并实现 |
| P2-1 | access token 无法吊销（无 `token_version`） | 随 L3-BPC-REQ-002 `token_version` 落地，或显式接受 15 分钟窗口 |
| P2-2 | JWT 无 `typ` / `aud` 隔离 | 随 L3-BPC-REQ-002 定义重置令牌时一并固定 |
| P3-1～P3-8 | 见 §三 P3 表 | 按需收敛，不阻断 |

## 九、第二轮加固：P1-1 / P2-1 / P2-2（2026-12-18）

### 9.1 P1-1 账号维度登录失败节流 —— **已闭环**

- 新增 `server/src/middlewares/login-throttle.js`：按 `sha256(trim + 小写后的邮箱)` 计数，失败（`401`）累加、成功（`200`）清零，达到 `LOGIN_ACCOUNT_MAX_FAILURES` 后窗口内一律 `429 / 1003`；窗口过期自动解锁，并用 `unref()` 的定时器回收陈旧桶。
- 挂载顺序：`router.post('/login', loginLimiter, validate(loginSchema), loginThrottle, authController.login)`（`server/src/routes/auth.routes.js:50-57`）——位于 IP 限流与入参校验之后，此时邮箱已完成 `trim` + 小写归一化。
- 关键取舍：计数键只由邮箱派生，不查库、不区分账号是否存在，因此 429 不是枚举信标；响应体与既有 IP 限流完全一致（`1003 / 请求过于频繁，请稍后再试`）。
- 配置：`LOGIN_ACCOUNT_MAX_FAILURES`（默认 10）、`LOGIN_ACCOUNT_WINDOW_MINUTES`（默认 15），已补 `.env.example`。
- 边界（已写入 SPEC §3.3）：内存计数按实例独立，多实例部署下阈值为「每实例每账号」，与现有 `express-rate-limit` 语义一致；如需全局口径需引入共享存储（Redis），本期不做。

### 9.2 P2-1 access token 可吊销（`token_version`）—— **已闭环**

- 迁移 `server/migrations/015_add_users_token_version.sql`（含 `.down.sql`）：`users.token_version INT UNSIGNED NOT NULL DEFAULT 0`。
- 签发：`token.js:13` 写入 `ver: user.tokenVersion ?? 0`；登录路径经 `findAuthAccountByEmail`、刷新路径经 `findById` 取到该值（两处 SELECT 已补列）。
- 校验：`authenticate.js:33-37` 以 `loadAuthState(userId)` 做一次主键查询比对 `ver`，不一致或用户不存在即 `401 / 1007`；`container.js:129-132` 注入 `userRepository.findAuthStateById`。
- 递增点：`userRepository.updatePasswordHash` 改为 `token_version = token_version + 1`，改密后该用户已签发的全部 access token 立即失效（此前仅 refresh token 被吊销，access token 仍有最长 15 分钟窗口）。
- 兼容：`ver` 缺失按 0 处理，与列默认值一致，升级前签发的令牌不会被误杀。
- 代价（须知情）：每个已鉴权请求增加一次主键查询；`/api/auth/me` 等接口在数据库不可用时由「本地验签通过」变为「401」，属预期取舍。

### 9.3 P2-2 JWT 用途隔离（`iss` / `aud`）—— **已闭环**

- `token.js:6-8` 导出 `JWT_ALGORITHM` / `JWT_ISSUER='bpc-auth'` / `JWT_AUDIENCE='bpc-api'`，签发与校验共用同一组常量；`authenticate.js:17-21` 在 `jwt.verify` 中同时传入 `issuer` 与 `audience`。
- 效果：将来 L3-BPC-REQ-002 若用同一 `JWT_SECRET` 签发重置令牌（`aud='bpc-{rest}'`），该类令牌直接调用业务接口会被 `401/1007` 拒绝。
- 副作用（已同步测试）：缺少 `iss`/`aud` 的历史令牌（升级前签发）全部失效——与 15 分钟 TTL 叠加，属可接受的发布影响；如需平滑过渡，可在发布窗口内临时容忍缺失 `iss`，本期未实现。

### 9.4 测试与实跑结果

| 文件 | 变更 | 结果 |
| --- | --- | --- |
| `server/tests/authenticate.test.js` | 重写：全部令牌补 `iss`/`aud`/`ver`，注入 `loadAuthState`；新增用例「issuer/audience 不匹配被拒」「版本不匹配 / 用户不存在被拒」「无 `exp` 被拒」 | 通过 |
| `server/tests/login-throttle.test.js` | 新增 7 个用例：阈值触发 429、大小写与空格归一化、成功清零、账号间隔离、窗口过期解锁、非 401 不计入、缺 email 放行 | 通过 |
| `server/tests/token.test.js` | 断言新增 `iss`/`aud`/`ver`，并覆盖 `tokenVersion` 透传 | 通过 |
| `server/tests/env.test.js` | 未改动（v1.16 用例保持全绿） | 通过 |

执行结果：

- `node --test tests/authenticate.test.js tests/token.test.js tests/login-throttle.test.js tests/env.test.js` → **26 / 26 通过**
- `npm test`（全量单元）→ **58 / 58 通过，0 失败**（此前并行改造遗留的 8 个 mock 失败已由该侧修复）
- `node --env-file=.env -e "import('./src/app.js')"` → 导入链路正常，`routes → container → 中间件` 无循环依赖

### 9.5 部署前置（阻断项，须先执行）

- **迁移 015 必须先于本版本代码上线**：`authenticate` 现在会查询 `users.token_version`，列缺失时所有已鉴权请求将返回 500。测试库与预发布库需同步执行 `015_add_users_token_version.sql`。
- `.env` 无需新增必填项（两个新变量均有默认值），生产如需调参请补 `LOGIN_ACCOUNT_MAX_FAILURES` / `LOGIN_ACCOUNT_WINDOW_MINUTES`。

### 9.6 仍未处置

| 编号 | 问题 | 说明 |
| --- | --- | --- |
| P3-1～P3-8 | 见 §三 P3 表 | 不阻断 |
| 新增边界 | 账号节流为进程内计数 | 多实例部署时阈值为每实例口径，与现有 IP 限流一致；如需全局口径需 Redis |
| 新增边界 | `iss`/`aud` 强制后旧令牌全部失效 | 发布窗口内用户需重新登录，最长影响一个 access token 生命周期（15 分钟） |
