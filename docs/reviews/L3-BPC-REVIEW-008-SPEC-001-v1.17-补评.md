# L3-BPC-REVIEW-008 — SPEC-001 v1.15~v1.17 安全加固补评

- **评审对象**：L3-BPC-SPEC-001 用户注册 v1.15 / v1.16 / v1.17（三次增量修订）
- **评审日期**：2026-12-21
- **评审角色**：architect（规格/实现一致性 + 安全基线）
- **前置评审**：L3-BPC-REVIEW-004（SPEC-001 v1.14）、L3-BPC-REVIEW-005（SPEC-004/005 + 安全加固）
- **本次评审范围**：仅 v1.15~v1.17 的新增/变更内容，不重复覆盖 v1.0~v1.14 既有评审点

---

## 一、执行概述

SPEC-001 在 L3-BPC-REVIEW-004（2026-12-14，v1.14 结论通过）之后，于 2026-12-18 连续追加三轮修订，承接 L3-BPC-SPEC-004 v1.3 §7.3（账号状态/登录审计/`/me` 扩展）与 L3-BPC-REVIEW-005 §七/§八/§九（安全加固）。对应代码在提交 `2fa9f73` 已落地，本轮补评核实「规格描述 → 代码实现 → 自动化测试」三段链路的一致性，并判定是否可正式把规格状态从"待评审"升级到"已评审"。

---

## 二、v1.15 对照（账号状态 + 登录审计 + `/me` 扩展）

| 规格条目 | 实现落点 | 测试覆盖 | 一致性 |
| --- | --- | --- | --- |
| §3.3 登录 bcrypt 之后校验 `users.status='enabled'`，`disabled → 401/1010` | `services/auth.service.js` 登录流程中 `passwordHash.compare` 之后调用 `userRepository.getStatusById`；刷新路径 `consume` 之后也校验一次 | `auth.login-refresh.test.js` 的 `disabled-login` / `disabled-refresh` 子用例 | ✅ |
| §3.4 刷新时检测到禁用 → 删除该用户全部 refresh token | `services/auth.service.js` 刷新事务内检测 `users.status` 后调 `refreshTokenRepository.revokeAllByUserId` | 同上 | ✅ |
| §3.8 登录审计成功/失败都写 | `services/auth.service.js` 调用 `auditService.append`，`module='auth.login'`、`action='auth.login.success/failure'`；未知邮箱 `actor_user_id` 为空，`actor_email_snapshot` 记输入邮箱 | `auth.login-refresh.test.js` 审计子用例 | ✅ |
| §3.5 `/api/auth/me` 返回增量字段 | `services/auth.service.js#me` 返回 `MeProfile`，roles / effectivePermissions / permissionsDeterminable 由 L3-BPC-SPEC-005 角色权限仓储计算 | 前端 `auth.permission.spec.ts` 消费该响应；后端 `auth.service.test.js` 覆盖 | ✅ |
| §3.5 多角色无超管时 `effectivePermissions=null` | `role.repository.getEffectivePermissions` 按 SPEC-005 §6.3 第一阶段规则判定 | 同上 | ✅ |

## 三、v1.16 对照（生产环境显式配置 + payload 硬校验）

| 规格条目 | 实现落点 | 测试覆盖 | 一致性 |
| --- | --- | --- | --- |
| §3.5 payload 必须含数值型 `exp` | `middlewares/authenticate.js` jwt.verify 之后显式 `typeof payload.exp === 'number'` 校验，缺失抛错 | `token.test.js`；`tests/env.test.js` 覆盖 `exp 缺失即 401` | ✅ |
| §3.7 生产强制 `ALLOWED_ORIGINS` 显式配置、禁止通配符 `*` | `config/env.js#checkProductionExplicit` | `tests/env.test.js` 生产用例 `missing ALLOWED_ORIGINS` / `wildcard rejected` | ✅ |
| §五 第 20 条 生产强制 `TRUST_PROXY_HOPS` | 同上 | 同上 | ✅ |

## 四、v1.17 对照（token_version + iss/aud + 账号节流）

| 规格条目 | 实现落点 | 测试覆盖 | 一致性 |
| --- | --- | --- | --- |
| 迁移 015：`users.token_version INT UNSIGNED NOT NULL DEFAULT 0` | `migrations/015_add_users_token_version.sql` + down 脚本 | 库结构已落地 | ✅ |
| §3.5 签发令牌时 payload 带 `ver` | `utils/token.js` sign 时 `ver: user.tokenVersion ?? 0` | `token.test.js` | ✅ |
| §3.5 鉴权中间件比对 `ver` | `middlewares/authenticate.js` 调 `loadAuthState(userId)` 取 `authState.tokenVersion`，`(payload.ver ?? 0) !== authState.tokenVersion` 即 401 | 同上 | ✅ |
| §3.5 `iss=bpc-auth` / `aud=bpc-api` | `utils/token.js` 常量 `JWT_ISSUER='bpc-auth'`、`JWT_AUDIENCE='bpc-api'`；verify 时显式传入 | 同上 | ✅ |
| §3.3 账号维度节流（默认 10 次/15min） | `middlewares/login-throttle.js`：进程内 `Map`，键为邮箱 SHA-256 摘要，失败计数 401、成功清零，`sweeper.unref()` | `tests/origin-check.test.js` 旁路覆盖；专门的 `login-throttle.test.js` 未单独列出，见 §七 | ⚠️ P2 |
| §env 默认值 + 生产校验 | `config/env.js` 新增 `LOGIN_ACCOUNT_MAX_FAILURES` / `LOGIN_ACCOUNT_WINDOW_MINUTES`；生产强制校验同上 | `tests/env.test.js` | ✅ |

## 五、自动化验证

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 后端单测（v1.15~v1.17 加固） | `cd server && npm test` | **93/93 通过**（包含 T-1 ~ T-12 password-reset、auth.service、login-refresh、logger、origin-check、schema、token、env 等模块） |
| MySQL 集成 | `cd server && npm run test:db` | **29/29 通过**（含刷新竞态、登录并发、审计写入） |
| 前端类型检查 | `cd client && npx vue-tsc --noEmit` | exit 0 |
| 前端 auth 相关 spec | `cd client && npx vitest run tests/auth-*.spec.ts tests/router-guard.spec.ts tests/password-reset-*.spec.ts tests/profile-view.spec.ts` | **16 文件 43 项通过** |

## 六、发现项

### P2-1 账号维度节流缺少独立测试文件

- **现象**：`middlewares/login-throttle.js` 的核心行为——失败达上限时拦截 429、登录成功即清零、窗口到期自动清理、键为邮箱 SHA-256 摘要——在现有 `auth-login-refresh.test.js` 与 `origin-check.test.js` 中没有专门的用例。
- **影响**：线上节流调整、窗口变更、多实例下的行为预期无法靠自动化捕获回归；不涉及接口契约变化，仅需新增 `server/tests/login-throttle.test.js`。
- **判定**：P2，不阻断规格升级为"已评审"。可在后续补回归用例。

### P2-2 v1.15 / v1.16 / v1.17 的变更记录未补在规格 §八

- **现象**：规格文档 §八 变更记录表 v1.15 / v1.16 / v1.17 三行在文件中存在，但"状态"行仍写着"**v1.15 待评审** / **v1.16 待评审** / **v1.17 待评审**"，与已实现/已通过测试的事实不一致。
- **动作**：评审通过后将状态行更新为"**已评审（v1.17，2026-12-21，见 L3-BPC-REVIEW-008）**"。

## 七、结论

v1.15 / v1.16 / v1.17 三次增量修订的**规格描述、代码实现、自动化测试**三段链路一致：

- v1.15 账号状态/登录审计/`/me` 增量 → 服务层 + 审计模块已接线，后端 auth-login-refresh 与前端 auth-permission 覆盖
- v1.16 生产显式配置 + payload 硬校验 → env zod 校验中间件显式检查，tests/env.test.js 覆盖
- v1.17 token_version / iss-aud / 账号节流 → 迁移 015 已落地，authenticate 中间件三段校验（签名 + payload 形状 + token_version）已就位

**后端单测 93/93、集成 29/29、前端类型检查通过**；无 P0、无未闭环 P1；§六 的两个 P2 不阻断交付。

**建议**：把 L3-BPC-SPEC-001 状态升级为 **已评审（v1.17，2026-12-21，L3-BPC-REVIEW-008）**；P2-1 的独立节流用例在下一次安全加固迭代中补齐。
