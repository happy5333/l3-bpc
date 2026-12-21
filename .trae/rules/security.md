# 安全规范

## 核心原则
1. 前端校验只提升体验，不是安全边界
2. 所有信任边界都必须重新校验
3. 最小权限原则：账号、接口、密钥都只给必要权限
4. 默认拒绝，显式放行

## 输入校验
1. 后端必须用 zod 重新校验所有输入，禁止信任前端
2. 校验 req.body、req.query、req.params
3. 限制字段长度、类型、格式，防止原型污染
   const createUserSchema = z.object({
     email: z.string().email().max(320),
     name: z.string().trim().min(1).max(50),
     password: z.string().min(8).max(128)
   })
4. 文件上传必须校验类型、大小，重命名后存储

## 认证与授权
1. 密码使用 bcrypt 或 argon2 哈希存储，禁止明文
2. JWT 设置合理过期时间，access token 短期 + refresh token 轮换
3. Cookie 设置 httpOnly、secure、sameSite: 'strict'
4. 敏感操作必须二次校验（改密码、改绑定手机）
5. 接口级鉴权：校验用户是否有权访问该资源，不能只判断是否登录

## 接口安全
1. 启用安全响应头：app.use(helmet())
2. 关闭技术栈暴露：app.disable('x-powered-by')
3. 接口限流：
   app.use('/api', rateLimit({ windowMs: 60_000, max: 100 }))
   登录、短信等敏感接口单独更严格的限流
4. CORS 配置白名单，禁止 origin: '*'
5. 生产环境强制 HTTPS，HTTP 自动跳转

## 敏感信息
1. 密钥、数据库连接串、JWT secret 全部走 .env
2. .env 必须加入 .gitignore，禁止提交版本库
3. 禁止在日志中打印密码、token、身份证号等敏感字段
4. 禁止将 .map、.ts 源码、.env 部署到生产环境
5. 错误响应禁止暴露堆栈、SQL 语句、内部路径

## 依赖安全
1. 定期执行 npm audit，及时修复高危漏洞
2. 锁定依赖版本，使用 lockfile
3. 谨慎引入来源不明的包，防止供应链攻击

## 代码保护（按部署场景）

### 场景一：部署自己服务器
- 代码不出门，无需特殊保护
- 前端关闭 sourcemap：build: { sourcemap: false }
- 重点放在服务器安全：防火墙、SSH 密钥登录、定期更新

### 场景二：交付他人服务器
- 前端：Vite 构建后用 javascript-obfuscator 混淆
  compact: true
  controlFlowFlattening: true
  stringArray: true
  stringArrayEncoding: ['base64']
  identifierNamesGenerator: 'hexadecimal'
- 后端：javascript-obfuscator 混淆 + bytenode 编译字节码
- 注意：bytenode 字节码与 Node 版本、平台相关，需在目标环境编译

## 核心提醒
只要代码运行在别人的机器上，就不存在绝对安全。
混淆与编译只能抬高逆向成本。
敏感逻辑（计费、授权、密钥校验）应保留在自己服务端，客户端只请求结果。