# ADR-001 — Refresh Token 竞态语义

- **状态**：已采纳
- **日期**：2026-12-21
- **关联规格**：L3-BPC-SPEC-001 v1.17 §3.3 登录/刷新、§3.5 JWT 载荷
- **关联测试**：`server/tests/integration/refresh.concurrency.test.js`（覆盖并发刷新 + 登出竞争场景）
- **关联实现**：`server/src/services/auth.service.js#refresh`

---

## 1. 背景

BPC 认证使用 refresh token 轮换机制：每次刷新成功后旧 refresh token 被物理删除，同时签发一条新 refresh token（通过 httpOnly Cookie 下发），access token 也随之轮换。该机制在两种并发场景下产生行为歧义，需要固化为明确的契约：

1. **并发刷新**：用户在两个 Tab/设备同时点击刷新按钮，两个请求几乎同时命中刷新接口。
2. **登出 vs 在途刷新**：用户在一个 Tab 登出（DELETE refresh_token），同时另一个 Tab 有一条刷新请求正在事务内执行。

这两类场景在多实例部署下更复杂，因为 MySQL 行锁只能串行化单表操作，无法感知请求来源（同一用户的合法并发 / 恶意重放 / 登出残留请求）。

---

## 2. 决策

### 决策 A：刷新被拒返回 1006/401，**不触发** revokeAll

当刷新接口返回 401（token 不存在/已消费/已吊销）时，后端**不**执行 `DELETE FROM refresh_tokens WHERE user_id = ?` 全清操作。

**理由**：
- 多实例/多 Tab 下，无法可靠区分"合法并发刷新导致被胜方吊销"和"登出已清理后残留请求"；两者在 SQL 层面都体现为"该行已不存在"。
- 强制 revokeAll 会误伤**所有会话**——如果用户只是在另一个 Tab 刷新成功了，这个 Tab 的被拒会把另一个 Tab 也踢下线，体验极差。
- 让前端根据 1006 自行调用 `logout` 并跳登录页即可。前端已经有统一的 1006 → redirect `/login` 逻辑（见 `client/src/api/auth.ts`）。

**代价**：窄窗口下存在"某 Tab 被踢，但用户以为还在登录"的体验缺口，依赖前端 1006 统一处理兜底。

### 决策 B：并发刷新的语义是「先到者胜」，后到者收到 1006，不补偿

两个 Tab 同时发刷新请求：

```
Tab A: SELECT ... WHERE token_hash = X          → 找到行
Tab B: SELECT ... WHERE token_hash = X          → 找到行（同一行）
Tab A: UPDATE ... WHERE token_hash = X AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()  → affectedRows = 1 ✓
Tab A: 发新 token Y → DELETE token X → INSERT token Y → COMMIT
Tab B: UPDATE ... WHERE token_hash = X AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()  → affectedRows = 0 ✗
Tab B: 401/1006 返回 → 前端跳登录
```

Tab A 胜出，签发新 refresh token Y；Tab B 的刷新请求看到 token X 已被消费 → 返回 1006，不补偿、不重新尝试刷新。

**理由**：
- 这个语义恰好是 `consume` 仓储方法（条件更新 + affectedRows 判胜负）的天然结果，不需要额外加锁。
- 重新尝试刷新需要跨 Tab 通信，前端实现复杂度高，且在 Tab B 收到 1006 时 token_version 已经 +1，重试也会因 token_version 不匹配而失败。

**代价**：Tab B 被踢下线，需要用户重新登录。这是「轮换即安全」的必然结果——旧 token 被吊销后就不应再能换出新 token。

### 决策 C：登出在途刷新的竞争 — 刷新完成后回查令牌，缺失则自毁

```
Logout Tab: DELETE FROM refresh_tokens WHERE id = R_1          → COMMIT
Refresh Tab: BEGIN
             SELECT ... WHERE token_hash = X  → 找到行（id = R_1）
             UPDATE ... WHERE token_hash = X ... → affectedRows = 1 （行仍有，事务排队等待 DELETE 释放锁）
             ← DELETE 先 COMMIT，UPDATE 拿到锁但 WHERE token_hash = X 匹配不上 → affectedRows = 0
             → 抛 1006
```

登出 DELETE 先 COMMIT → 刷新事务里的 UPDATE 拿到锁后 WHERE 不再匹配 → affectedRows = 0 → 抛 1006。

**理由**：登出 DELETE 本身就是「全清 refresh_tokens」的语义，事务顺序自然保证登出先于刷新；后到的刷新被 DELETE 覆盖后，返回 1006 让前端跳登录，不额外做补偿。

**代价**：窄窗口下刷新请求会因登出而被动结束，体验和决策 B 一致——用户需要重新登录。

---

## 3. 实现位置

| 位置 | 文件 | 行为 |
| --- | --- | --- |
| 消费令牌 | `server/src/repositories/refresh-token.repository.js#consume` | 条件更新，`affectedRows` 判胜负，=0 抛 `AUTH_TOKEN_INVALID: 1006` |
| 全清 refresh_tokens | `server/src/repositories/refresh-token.repository.js#revokeAllByUserId` | 登出 / 密码重置成功时调用；**刷新被拒的 1006 路径不调用** |
| 刷新流程 | `server/src/services/auth.service.js#refresh` | try 块中 consume + 创建新 token；catch 到 1006 时 rethrow，不追加 revokeAll |
| 前端兜底 | `client/src/api/http.ts` | 拦截器捕获 code=1006 → `auth.logout()` + `router.replace('/login')` |

---

## 4. 测试覆盖

`server/tests/integration/refresh.concurrency.test.js` 覆盖：

| 场景 | 预期 |
| --- | --- |
| 同一用户两条并发刷新（无登出干扰） | 先到者胜（affectedRows=1 正常发新 token），后到者 affectedRows=0 → 1006 → 最终 refresh_tokens 只剩 1 行 |
| 登出后立即刷新 | 登出 DELETE 先 COMMIT → 刷新 consume 看到 token_hash 不存在 → 1006 → 最终 refresh_tokens 为 0 行 |
| 刷新成功后登出 | 登出 DELETE 能清掉新签发的 refresh token |

所有场景均断言：**刷新被拒路径不触发 revokeAll**（可以通过在消费令牌的事务与 DELETE 之间插入延迟来观察）。

---

## 5. 后续（有意推迟）

- 如果未来 BPC 需要支持"多设备同时在线，一个设备刷新不影响另一个"的语义（偏离轮换安全模型），需要引入**令牌池**机制（每用户同时存在 ≤N 条活跃 refresh token），并配合 `revoked_after` 字段替代物理删除。
- 当前 L3 规格明确排除了这个语义，**不在本次迭代范围**，记为可接受的已知取舍。

---

## 6. 变更历史

| 日期 | 事件 |
| --- | --- |
| 2026-12-14 | refresh token 轮换最初实现，`consume` 方法 `UPDATE ... WHERE token_hash=? AND used_at IS NULL` |
| 2026-12-18 | L3-BPC-REVIEW-005 §九 安全加固：引入 `token_version`，登录/刷新都带 `ver` payload；账号维度节流落地 |
| 2026-12-20 | `password-reset.service.js#resetPassword` 追加 token_version+1 + DELETE refresh_tokens（物理清会话） |
| 2026-12-21 | 整理三份竞争场景的最终语义决策，固化为本 ADR；并在项目记忆 Lessons Learned 记录"刷新被拒不触发全清"与"登出在途刷新竞争"两条 |
