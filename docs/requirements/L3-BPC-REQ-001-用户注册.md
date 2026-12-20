# L3-BPC-REQ-001 用户注册

## 一、背景与目标
系统需要为终端用户提供账号体系入口。首个功能为用户自主注册：用户使用邮箱与密码创建账号，密码必须加密存储，不得以任何形式落库明文。

- 目标用户：首次使用系统的访客
- 业务价值：建立账号体系，为后续登录、鉴权与业务功能提供身份基础

## 二、功能需求

| 编号 | 需求描述 | 优先级 |
| --- | --- | --- |
| FR-1 | 支持使用邮箱 + 密码注册账号 | P0 |
| FR-2 | 邮箱格式校验，且全局唯一，重复注册需明确提示 | P0 |
| FR-3 | 密码加密存储（使用带盐的慢哈希算法），任何接口与日志不得回显密码 | P0 |
| FR-4 | 注册接口需限流，防止批量注册与暴力尝试 | P1 |
| FR-5 | 提供注册页面，含表单校验、提交中状态与错误提示 | P1 |
| FR-6 | 注册成功后签发 access token 并随响应返回 | P0 |
| FR-7 | 支持邮箱 + 密码登录，登录成功签发 access token 与 refresh token | P0 |
| FR-8 | 支持使用 refresh token 换取新 token，并轮换旧 refresh token | P0 |
| FR-9 | 提供 access token 鉴权中间件，并以 `GET /api/auth/me` 作为受保护接口示例 | P1 |
| FR-10 | 支持登出：凭 refresh token 删除当前会话记录，access token 过期时仍可登出 | P1 |
| FR-11 | 提供登录页与登录态管理：refresh token 通过 httpOnly Cookie 下发（会话级）、access token 仅存内存、自动刷新、路由守卫、退出登录 | P1 |

## 三、非功能需求

| 编号 | 需求描述 |
| --- | --- |
| NFR-1 | 密码哈希使用 bcrypt（cost ≥ 10），禁止 MD5/SHA1 等快哈希 |
| NFR-2 | 接口响应统一为 `{ code, message, data }`，不暴露堆栈与 SQL |
| NFR-3 | 输入在服务端用 zod 重新校验，不信任前端校验 |
| NFR-4 | 邮箱唯一性由数据库唯一索引兜底，避免并发重复注册 |
| NFR-5 | 注册接口限流：单 IP 10 次/小时（可配置） |
| NFR-6 | Cookie 会话必须启用 httpOnly + SameSite=Strict，并对写操作校验 Origin，防止 CSRF 与脚本读取 token |
| NFR-7 | 过期 refresh token 必须定时清理（服务启动时 + 每 60 分钟，可配置），登出即删除当前记录 |
| NFR-8 | 同一浏览器多标签页必须共享登录态且互不干扰：刷新与登出经跨标签互斥（Web Locks）串行执行，避免并发轮换被判定为 token 重用 |
| NFR-9 | 含令牌的响应必须设置 `Cache-Control: no-store`；refresh 与 logout 接口需独立限流 |

## 四、验收标准
1. 合法邮箱 + 合规密码 → 注册成功，返回用户 id、邮箱与有效 access token，数据库中 `password_hash` 为 bcrypt 哈希且不等于明文
2. 邮箱格式非法 → 400，提示参数错误，不写库
3. 密码不符合策略 → 400，提示密码规则，不写库
4. 邮箱已存在 → 409，提示邮箱已被注册
5. 并发相同邮箱注册 → 仅一条成功，另一条返回 409
6. 超限请求 → 429
7. 全流程响应与日志中不出现密码明文
8. 正确凭据登录 → 200，返回 access token 与 refresh token
9. 错误凭据登录 → 401，提示「邮箱或密码错误」，不区分账号是否存在
10. 有效 refresh token 刷新 → 200 并轮换；重复使用旧 token → 401，且该用户全部 refresh token 失效
11. 携带有效 access token 访问受保护接口 → 200；无 token 或 token 无效 → 401
12. 登出后该 refresh token 无法再次刷新 → 401；重复登出仍返回 200
13. 登录后刷新页面仍保持登录（凭 Cookie 静默恢复登录态）；access token 过期时自动刷新并对用户无感
14. access token 已过期时点击退出登录，仍能删除当前 refresh token 记录
15. 关闭浏览器或主动登出后，refresh Cookie 失效，需重新登录（会话 Cookie 无 Max-Age）
16. 页面脚本无法读取 refresh token，access token 不写入 localStorage / sessionStorage
17. 同一浏览器打开多个标签页不会互相登出：并发刷新经跨标签互斥串行化，仅一次轮换生效
18. 密码 UTF-8 超过 72 字节 → 400，提示长度限制（避免 bcrypt 截断）

## 五、范围边界（Out of Scope）
- 邮箱验证 / 激活（本期注册即生效，按假设 A-1 执行）
- 邮箱验证（注册即生效）、第三方登录
- 多设备会话管理页面（服务端仅按 refresh token 粒度删除）
- 第三方登录、手机号注册、找回密码
- 用户资料完善（昵称、头像等）

## 六、假设与待确认
- A-1：**注册即生效**，不做邮箱验证码或激活链接（后续可追加）
- A-2：密码策略为 **8–64 位，必须同时包含字母与数字**，允许特殊字符；UTF-8 编码后不得超过 **72 字节**（bcrypt 输入上限，超限拒绝而非截断）
- A-3：注册成功即签发 **access token**（JWT，有效期 **15 分钟**，可配置）；登录成功签发 access token + **refresh token**（服务端有效期 1 天，每次刷新轮换）。注册不返回 refresh token。前端登录页、登录态与登出交互已纳入本期实现。refresh token 通过 **httpOnly 会话 Cookie** 下发（关闭浏览器即失效，SameSite=Strict，生产环境 Secure），access token 仅保存在前端内存，不写入任何浏览器存储

以上假设如与预期不符，请在评审时提出，本需求与 L3-BPC-SPEC-001 将同步修订。

## 七、变更记录
| 日期 | 版本 | 说明 |
| --- | --- | --- |
| 2026-12-13 | v1.0 | 初稿，基于本轮澄清与假设 A-1 ~ A-3 |
| 2026-12-13 | v1.1 | 按用户反馈新增 FR-6：注册成功签发 access token，同步修订 A-3 与验收标准 |
| 2026-12-13 | v1.2 | 追加 FR-7/FR-8：登录与 refresh token 轮换，更新验收标准与范围边界 |
| 2026-12-13 | v1.3 | 追加 FR-9：access token 鉴权中间件与受保护接口示例 |
| 2026-12-13 | v1.4 | 追加 FR-10：登出与 refresh token 吊销 |
| 2026-12-13 | v1.5 | 追加 FR-11：前端登录页与登录态管理 |
| 2026-12-13 | v1.6 | 按评审修复：登出改为凭 refresh token，补充 access token 过期登出验收标准，修正范围表述 |
| 2026-12-13 | v1.7 | 会话级登录：token 改用 sessionStorage，关闭浏览器即失效；refresh token 有效期调整为 1 天 |
| 2026-12-13 | v1.8 | 认证改为 httpOnly Cookie 方案：refresh token 走会话 Cookie，access token 仅存内存；补充 CSRF 与脚本不可读要求 |
| 2026-12-13 | v1.9 | 登出即物理删除 refresh token 记录，不再保留已登出的 token |
| 2026-12-13 | v1.10 | 新增 NFR-7：过期 refresh token 定时清理 |
| 2026-12-14 | v1.11 | 按 L3-BPC-REVIEW-002 补充：A-2 密码 72 字节上限；NFR-8 多标签页跨标签互斥（Web Locks）；NFR-9 令牌响应不缓存与 refresh/logout 限流；验收标准新增 17、18 |
| 2026-12-14 | v1.12 | 无新增需求；明确 FR-3 的日志脱敏范围：错误对象（`err`）携带的 token、密码、Cookie 同样不得明文落盘 |
| 2026-12-14 | v1.13 | 无新增需求；按 L3-BPC-REVIEW-003 同步规格澄清：多标签页为「串行轮换」而非共享令牌，登出遇 429 时会话可能仍存活属已接受边界 |
