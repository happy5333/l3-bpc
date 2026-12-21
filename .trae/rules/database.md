# 数据库规范（MySQL 8.0）

## 连接配置
1. 使用 mysql2/promise 连接池，connectionLimit 设为 10
2. 连接信息全部从环境变量读取，禁止硬编码
3. 应用账号只授予必要权限（SELECT/INSERT/UPDATE/DELETE），禁止使用 root
4. 设置 connectTimeout 与 waitForConnections: true
5. 禁止开启 multipleStatements

## SQL 安全
1. 绝对禁止拼接 SQL 字符串
2. 一律使用参数化查询：
   const [rows] = await pool.execute('SELECT * FROM users WHERE id = ?', [id])
3. 表名、列名如需动态传入，必须做白名单校验
4. ORDER BY / LIMIT 等无法参数化的位置，必须白名单映射

## 命名规范
1. 库名、表名、字段名统一使用小写下划线命名（snake_case）
2. 表名使用复数名词，如 users、order_items
3. 外键字段命名为 关联表名_id，如 user_id
4. 索引命名：idx_表名_字段名；唯一索引：uk_表名_字段名
5. 禁止使用 MySQL 保留字作为标识符

## 表设计规范
1. 每张表必须包含：
   - id：主键，BIGINT UNSIGNED AUTO_INCREMENT
   - created_at：DATETIME，默认 CURRENT_TIMESTAMP
   - updated_at：DATETIME，默认 CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
2. 所有字段必须添加 COMMENT 注释
3. 字段尽量声明 NOT NULL 并给默认值，避免三值逻辑陷阱
4. 布尔值使用 TINYINT(1)，金额使用 DECIMAL，禁止 FLOAT/DOUBLE
5. 字符串长度按需设定，超长文本用 TEXT
6. 字符集统一 utf8mb4，排序规则 utf8mb4_general_ci

## 索引规范
1. 高频查询字段、外键字段必须建立索引
2. 联合索引遵循最左前缀原则，区分度高的字段放前面
3. 单表索引数量控制在 5 个以内，避免过度索引
4. 禁止在 WHERE 条件中对字段使用函数，会导致索引失效
5. 前缀索引适用于长字符串，需评估区分度

## 事务规范
1. 涉及多表写入的操作必须使用事务
2. 事务范围尽量小，禁止在事务中做网络请求
3. 必须处理异常回滚：
   try { await conn.beginTransaction(); ... await conn.commit() }
   catch (e) { await conn.rollback(); throw e }
4. 高并发场景注意隔离级别与间隙锁

## 查询规范
1. 禁止 SELECT *，明确指定字段
2. 列表查询必须分页，默认 limit 20，上限 100
3. 只查询需要的列，优先使用覆盖索引
4. 大表避免使用 OFFSET 深分页，改用游标分页（WHERE id > ?）
5. 禁止在应用层做本应由数据库完成的聚合

## 迁移与备份
1. 表结构变更必须通过迁移脚本管理，禁止直接改线上库
2. 迁移脚本必须可回滚
3. 定期备份，生产环境变更前先备份