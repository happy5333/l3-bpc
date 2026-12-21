# 部署与运维规范

## 部署模式

### 模式一：自有服务器部署（Web 访问）
- 前端构建产物由 Nginx 托管静态文件
- 后端以 Docker 容器或 systemd 服务运行
- 数据库独立部署，不与应用同机（生产环境）

### 模式二：交付他人服务器
- 提供 Docker Compose 一键部署包
- 附带 .env.example 配置模板与部署文档
- 后端代码需按 security.md 做混淆或字节码处理

## 构建规范
1. 前端：pnpm build，产物输出到 dist/，开启压缩与按需加载
2. 后端：多阶段 Docker 构建，最终镜像只包含运行所需文件
3. 构建环境与运行环境隔离，禁止在运行镜像中保留 devDependencies
4. 镜像使用固定版本号标签，禁止只用 latest

## Docker 规范
1. 使用精简基础镜像（node:22-alpine 或 distroless）
2. 容器内以非 root 用户运行
3. 暴露最小端口集合
4. 设置资源限制（memory、cpu）
5. 健康检查：healthcheck 配置 /health 接口
6. 日志输出到 stdout/stderr，交由容器运行时收集

示例（后端多阶段构建）：
FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --production

FROM node:22-alpine
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]

## Nginx 配置
1. 静态资源托管前端 dist，开启 gzip/brotli
2. 反向代理 /api 到后端服务
3. 配置 HTTPS，启用 HTTP/2
4. 静态资源设置长缓存（带 hash 的文件 Cache-Control: max-age=31536000）
5. index.html 禁止缓存
6. 配置合理的 client_max_body_size

## 环境变量管理
1. 所有环境差异项走环境变量，禁止硬编码
2. 提供 .env.example 模板，标注每项用途
3. 生产环境密钥通过安全方式注入（Secret Manager、CI 变量），禁止写入镜像
4. 启动时校验必填变量，缺失立即退出

## 日志与监控
1. 应用日志使用 pino，输出 JSON 格式，便于采集
2. 日志分级：error / warn / info / debug，生产默认 info
3. 接入日志收集（如 Loki、ELK），禁止只依赖本地文件
4. 配置健康检查接口 /health，供探活使用
5. 关键指标监控：响应时间、错误率、连接池占用
6. 配置告警：服务宕机、错误率突增、磁盘空间不足

## 数据库运维
1. 生产库禁止应用账号执行 DDL
2. 定期自动备份，备份文件异地存储
3. 迁移脚本版本化管理，上线前在测试环境验证
4. 慢查询日志开启，定期分析优化
5. 禁止在业务高峰期执行大表结构变更

## 发布流程
1. 禁止直接修改生产环境代码
2. 发布前在预发布环境验证
3. 使用 CI/CD 自动化构建与部署
4. 发布前备份数据库
5. 保留上一版本镜像，支持快速回滚
6. 发布后验证核心接口可用性

## 安全基线
1. 服务器仅开放必要端口，其余通过防火墙关闭
2. SSH 禁用密码登录，仅允许密钥认证
3. 定期更新系统补丁与依赖版本
4. 数据库端口禁止对公网开放
5. 启用 fail2ban 等防护，防止暴力破解

## 备份与容灾
1. 数据库每日全量备份 + binlog 增量
2. 备份定期做恢复演练，确保可用
3. 重要配置与迁移脚本纳入版本控制
4. 制定故障响应流程，明确责任人