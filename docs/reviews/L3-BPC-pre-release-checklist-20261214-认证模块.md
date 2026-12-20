# 预发布环境补测清单：认证模块

| 项目 | 内容 |
| --- | --- |
| 清单编号 | pre-release-checklist-20261214-auth |
| 来源 | `docs/reviews/L3-BPC-REVIEW-004-auth.md` 第十章（未验证项）与第十一章 |
| 关联规格 | `docs/specs/L3-BPC-SPEC-001-用户注册.md` v1.13 |
| 适用版本 | 认证模块（注册 / 登录 / refresh 轮换 / 登出 / Origin / 限流 / 前端登录态） |
| 代码基线 | `server npm test` 38/38、`npm run test:db` 18/18、`client npm test` 15/15、`client npm run build` 通过 |
| 执行环境 | 预发布（Nginx + HTTPS + 生产模式后端 + 预发布 MySQL） |
| 结论口径 | R-1、R-4 不通过 → 按 P1 暂停发布并重评；其余不通过 → 登记 P2，涉安全/可用性升级 P1 |

## 一、使用说明

1. 先完成第二章环境前置（E-1～E-5），任一未满足则本清单结果无效。
2. 按第三章逐条执行，勾选 `- [ ]` 并在「实测结果」列填写结论（符合 / 不符合 + 简述）。
3. 每条必须留存证据（截图、命令输出、日志片段），归档到本次预发布记录。
4. 全部完成后填写第六章签署表，并把结论回填到 `L3-BPC-REVIEW-004-auth.md` 第十一章末尾。

## 二、环境前置

| 编号 | 前置项 | 要求 | 完成 |
| --- | --- | --- | --- |
| E-1 | 部署拓扑 | 前端 `dist/` 由 Nginx 托管，`/api` 反代到后端；TLS 为正式证书（非自签） | - [ ] |
| E-2 | 后端环境变量 | `NODE_ENV=production`；`TRUST_PROXY_HOPS=1`（单跳 Nginx）；`ALLOWED_ORIGINS` 为正式前端源；`JWT_SECRET` 为 ≥32 字符随机值；`DB_*` 指向预发布库；`REFRESH_RATE_LIMIT_MAX` 与 `API_RATE_LIMIT_MAX` 保持 `REFRESH_RATE_LIMIT_MAX < API_RATE_LIMIT_MAX` | - [ ] |
| E-3 | 日志 | pino JSON 输出到 stdout 并被采集（Loki/ELK 或可检索文件），字段可全文检索 | - [ ] |
| E-4 | 测试账号 | 准备 3 个测试账号（A/B/C），结束后可清理；不使用真实用户 | - [ ] |
| E-5 | 工具 | Chrome/Edge DevTools（Network、Application）；`curl`；两个独立浏览器配置（模拟两台设备） | - [ ] |

## 三、补测项

### R-1 生产 Cookie 属性（T-33）

- 前置：E-1、E-2；通过 HTTPS 访问。
- 步骤
  - [ ] 账号 A 登录
  - [ ] DevTools → Application → Cookies 查看 `bpc_refresh_token`
  - [ ] `curl -i` 复看登录响应 `Set-Cookie`
  - [ ] 用 `http://` 访问同一路径
  - [ ] 完全关闭浏览器后重开，访问 `/profile`
- 预期：`Secure; HttpOnly; SameSite=Strict; Path=/api/auth`，**无** `Max-Age`/`Expires`；HTTP 被 301/308 跳转 HTTPS；重开浏览器后需重新登录
- 证据：Cookie 截图 + `Set-Cookie` 原文
- 实测结果：

### R-2 日志脱敏运行时验证（T-8）

- 前置：E-3。
- 步骤
  - [ ] 正常登录、刷新、登出各一次
  - [ ] 触发错误密码、过期 access token、伪造 refresh Cookie 各一次
  - [ ] 在日志中检索：`Bearer `、refresh token 明文、密码明文、`bpc_refresh_token=`
- 预期：以上敏感值均输出 `[REDACTED]`；日志中不存在可用于重放的 token 明文
- 证据：检索命令与命中条数（明文应为 0）
- 实测结果：（自动化）`server/tests/logger.test.js` 已覆盖并随 `npm test` 通过（42/42），断言敏感字段均 `[REDACTED]`；预发布环境真实日志检索（E-3）仍待执行。

### R-3 真实浏览器双标签并发刷新（T-35）

- 前置：E-1；账号 B。
- 步骤
  - [ ] 同一浏览器配置打开两个标签，同时进入 `/profile`（或同时按 F5）
  - [ ] Network 过滤 `/api/auth/refresh`，记录两请求的发起时间与耗时
  - [ ] 重复 5 轮
  - [ ] 观察是否出现「登录已过期，请重新登录」
- 预期：两标签的刷新请求串行（时间区间不重叠）；无 401/1006 导致的强制登出；5 轮均保持登录
- 证据：至少两轮请求时间线截图
- 实测结果：

### R-4 Nginx / Docker 拓扑与限流口径（T-7 / T-18 / T-32）

- 前置：E-1、E-2。
- 步骤
  - [ ] `curl -I` 检查：HTTP→HTTPS、HTTP/2、gzip、`index.html` 不缓存、带 hash 资源长缓存
  - [ ] 从客户端 IP1 连续登录 10 次，第 11 次观察状态码
  - [ ] 从客户端 IP2 重复上述操作
  - [ ] 伪造 `X-Forwarded-For: 1.2.3.4` 再登录，确认未获得额外额度
  - [ ] `Origin: https://evil.test` 跨站 POST `/api/auth/login`、`/refresh`、`/logout`
  - [ ] `nginx -T` 核对 `client_max_body_size` 与代理头设置
- 预期：响应头符合 `deployment.md`；两个真实 IP 独立计数，第 11 次均为 429/1003；伪造 XFF 无效；跨站三端点均 403/1008
- 证据：`curl -I` 输出、两 IP 的 429 时间点、403 响应体
- 实测结果：

### R-5 Axios 真实错误链路（T-28 / T-29）

- 前置：E-1；账号 C。
- 步骤
  - [ ] 登录后停掉后端或断网，触发一次业务请求
  - [ ] 恢复后端，确认可继续使用
  - [ ] 单独让 `/api/auth/refresh` 返回 500，再触发 401 重放
- 预期：刷新失败时只提示一次「登录已过期」并跳转 `/login`；无重复 toast、无刷新死循环；恢复后可正常登录使用
- 证据：Network + Console 截图或录屏
- 实测结果：

### R-6 Git / 禁区核查

- 前置：正式仓库（含 `.git`）。
- 步骤
  - [ ] `git ls-files | grep -E '(^|/)\.env$'` 应为空
  - [ ] `git log --all -- server/.env` 应为空
  - [ ] `git diff --stat`（本轮相对上一基线）核对改动范围
  - [ ] 确认锁文件仅由包管理器更新、无手工编辑
- 预期：`.env` 从未被跟踪；diff 仅含 `server/src`、`server/tests`、`client/src`、`client/tests`、`docs/` 的预期文件
- 证据：命令与输出原文
- 实测结果：

### R-7 容器与运行基线

- 前置：Docker 部署包。
- 步骤
  - [ ] 确认镜像为 `node:22-alpine` 多阶段构建、非 root 运行
  - [ ] `docker inspect` 查看 memory/cpu 限制与 healthcheck
  - [ ] `docker stop`（SIGTERM）观察退出过程
- 预期：限制与 healthcheck 均存在；优雅关闭，无强制 kill、连接池正常释放
- 证据：`docker inspect` 摘要、关闭日志
- 实测结果：

### R-8 HTTP 级补充（T-22 / T-24 / T-31）

- 前置：E-1、E-4、E-5。
- 步骤
  - [ ] 账号 C 登录后，在 DB 删除该用户，再访问 `/api/auth/me`
  - [ ] 两个浏览器配置分别登录账号 A（两处会话）；在一处登出后，另一处继续刷新
  - [ ] 关闭浏览器后重开，访问 `/profile`
- 预期：① 返回 404/1004；② 登出只删除当前记录，另一处仍可刷新成功；③ 会话 Cookie 已失效，需重新登录
- 证据：响应体 + 对应 DB 查询结果
- 实测结果：

### R-9 注册表单前端用例（T-9 / T-10）

- 前置：前端测试环境。
- 步骤
  - [ ] 补充并执行 Vitest 用例：空表单、非法邮箱、弱密码、重复邮箱（1002 回填邮箱字段）
- 预期：4 条通过；字段级错误渲染到对应表单项
- 证据：`client npm test` 输出
- 实测结果：已补充 `client/tests/register-view.spec.ts`（5 用例：空表单/非法邮箱/弱密码/两次不一致/409 回填），`client npm test` 7 文件 20 用例全部通过。

### R-10 启动 fail-fast（T-12）

- 前置：可控制后端环境变量。
- 步骤
  - [ ] 删除 `JWT_SECRET` 启动服务
  - [ ] `JWT_SECRET` 设为 31 字符再启动
- 预期：两次均启动即退出，日志给出字段级错误，不监听端口
- 证据：启动输出片段
- 实测结果：已补充 `server/tests/env.test.js`（缺 JWT_SECRET、JWT_SECRET 31 字符、合法环境三用例），`server npm test` 42/42 通过。

### R-11 监控与告警

- 前置：E-3。
- 步骤
  - [ ] 确认存在错误率、429 次数、连接池占用指标
  - [ ] 制造 5 次 500 与 10 次 429
- 预期：指标可见，告警可触发
- 证据：监控面板截图
- 实测结果：

## 四、回归基线（补测前后各执行一次）

| 命令 | 通过标准 | 补测前 | 补测后 |
| --- | --- | --- | --- |
| `server: npm test` | 38/38，0 跳过 | - [ ] | - [ ] |
| `server: npm run test:db` | 18/18 | - [ ] | - [ ] |
| `client: npm test` | 6 文件 / 15 用例 | - [ ] | - [ ] |
| `client: npm run build` | vue-tsc 无错误 + vite 构建成功 | - [ ] | - [ ] |

## 五、结果汇总

| 编号 | 结论（符合 / 不符合） | 问题级别（不通过时） | 责任人 | 证据位置 |
| --- | --- | --- | --- | --- |
| R-1 |  |  |  |  |
| R-2 |  |  |  |  |
| R-3 |  |  |  |  |
| R-4 |  |  |  |  |
| R-5 |  |  |  |  |
| R-6 |  |  |  |  |
| R-7 |  |  |  |  |
| R-8 |  |  |  |  |
| R-9 |  |  |  |  |
| R-10 |  |  |  |  |
| R-11 |  |  |  |  |

## 六、签署

| 项目 | 内容 |
| --- | --- |
| 执行人 / 日期 |  |
| 复核人 / 日期 |  |
| 总体结论 | 通过 / 有条件通过 / 不通过 |
| 遗留问题编号 |  |
| 是否回填 L3-BPC-REVIEW-004 | - [ ] 已在 `L3-BPC-REVIEW-004-auth.md` 第十一章追加结论 |
