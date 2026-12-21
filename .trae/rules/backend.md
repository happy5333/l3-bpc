# 后端开发规范（Node.js + Express）

## 技术栈
- Node.js（建议 22 LTS）+ Express
- mysql2（Promise 模式，连接池）
- zod 参数校验
- jsonwebtoken 认证
- helmet 安全响应头
- express-rate-limit 限流
- pino 结构化日志

## 项目结构
server/
├── src/
│   ├── routes/         # 路由定义，只做 URL 映射
│   ├── controllers/    # 请求编排、参数提取、响应格式化
│   ├── services/       # 业务逻辑，不感知 HTTP
│   ├── repositories/   # 数据访问，所有 SQL 集中在此
│   ├── middlewares/    # 认证、校验、日志、错误处理
│   ├── schemas/        # zod 输入校验规则
│   ├── config/         # 环境变量集中管理
│   ├── utils/          # 纯函数工具、logger、错误类
│   ├── app.js          # 创建 Express 应用（不调用 listen）
│   └── server.js       # 启动服务、连接数据库
├── .env
└── package.json

## 分层规范
依赖方向只能由外向内：routes → controllers → services → repositories

1. routes：只负责映射，一行一条路由
   router.post('/users', validate(createUserSchema), userController.create)

2. controllers：提取 req 参数，调用 service，返回响应，不含业务逻辑
   出错统一 next(err)，交给全局错误中间件

3. services：核心业务规则、事务边界、跨模块编排
   禁止出现 req/res、状态码、SQL 语句

4. repositories：所有 SQL 集中在此，返回领域对象而非原始行
   禁止出现 HTTP 状态码、业务判断

## 配置管理
1. 环境变量只在 config/env.js 中读取，其他文件禁止直接访问 process.env
2. 启动时用 zod 校验环境变量，缺失则立即退出（fail fast）
3. 禁止硬编码密钥、连接串

## 错误处理
1. 定义统一错误类 AppError（message、statusCode、code、isOperational）
2. 全局错误中间件注册在最后，区分可预期错误与程序错误
3. 500 错误记录日志并隐藏堆栈，业务错误返回明确信息
4. 响应格式统一：{ code, message, data }

## 输入校验
1. 在系统边界用 zod 校验，内部信任类型
2. 校验 req.body、req.query、req.params，防止原型污染
3. 限制字段长度、类型、格式

## 编码规范
1. 统一使用 async/await，禁止回调嵌套
2. 禁止在生产代码中使用同步函数
3. 每个模块独立导出，避免循环依赖
4. 使用 pino 输出结构化日志，禁止 console.log
5. 大响应使用流，避免一次性加载

## 性能与可靠性
1. 启用 compression 或交由 Nginx 处理 gzip
2. 数据库使用连接池，设置查询超时
3. 高频 GET 接口可加缓存
4. 实现优雅关闭：监听 SIGTERM/SIGINT，关闭服务与数据库连接
5. CPU 密集任务使用 worker_threads 或独立服务