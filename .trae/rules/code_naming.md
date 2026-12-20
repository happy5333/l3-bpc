# 编码约定（轻量版）

本文件是 L3-BPC-REQ-006 五段式编号体系的**轻量替代方案**，只约束三项随时可升级的编码口径，不引入注册表、发号脚本与 CI 校验。完整编号体系见 `docs/requirements/L3-BPC-REQ-006-系统开发级编码规则.md`，当前暂不实施。

## 一、权限点编码

格式：`<资源>:<动作>`

1. 资源：单数、英文小写，与所属菜单 code 的末段一致（`system.users` → `user`）。
2. 动作：英文小写，多词用短横线连接（`reset-password`、`set-current`、`assign-perm`）。
3. 动作词表固定，不得自造同义词：查看 `read`、新建 `create`、修改 `update`、删除 `delete`、启停 `status`、移动 `move`。
4. 全库唯一，由 `permission_actions` 的 `(tenant_id, code)` 唯一键保证。
5. 新增权限点前必须先查 `server/migrations/014_seed_permission_catalog.sql`，已有同义项一律复用，禁止重复定义。
6. 权限点一经上线不得改名；确需调整只新增并停用旧项，不复用旧码。

现有清单（不得随意改动）：

```
user:read            user:create          user:update          user:reset-password
role:read            role:create          role:update          role:delete          role:assign-perm
org:read             org:create           org:update           org:move             org:status   org:delete
cycle:read           cycle:create         cycle:update         cycle:delete         cycle:status cycle:set-current
param:read           param:update
audit:read
```

## 二、数据库字段

1. 命名 snake_case，表内唯一，遵循 `database.md`。
2. 每个字段必须写 `COMMENT`，内容是业务含义，禁止复述类型或写无意义注释。
3. 权限目录 `permission_fields.code` 必须与物理列名**完全一致**，不得起别名（`phone` 对应 `phone`，不得写成 `user_phone`）。
4. 新增字段的顺序固定：① 迁移脚本（含 COMMENT）→ ② seed 权限目录 → ③ 前端绑定，三步在同一提交内完成。
5. 字段含义由数据库列承载，不再在代码里维护第二套字段清单。

## 三、接口路径

格式：`/api/<模块>/<资源>`，资源用复数。

1. 模块段与权限模块命名空间保持一致：`system`、`auth`。
2. 动作用 HTTP 方法表达，**不在路径写动词**：

   ```
   正确  POST   /api/system/users/:id/status
   正确  PUT    /api/system/users/:id/roles
   错误  POST   /api/system/updateUser
   错误  POST   /api/system/users/delete
   ```

3. 子资源用路径嵌套表达归属，层级不超过三层。
4. 例外：无 REST 语义的状态迁移动作允许用短横线子路径，现有 `password-reset`、`set-current` 属既有约定，保留不动；新增同类写法需在提交说明中给出理由。

## 四、升级路径

1. 本文件不涉及 `obj_no` 字段、编号注册表、`code:new` 发号脚本与校验流水线。
2. 将来接入 L1 平台时，上述三项口径可一次性映射为 `PE`（权限点）、`CL`（数据库字段）、`AP`（接口）编号，业务代码与授权数据无需改动。
3. 升级触发条件（满足任一即可启动 L3-BPC-REQ-006 落地）：出现第二个子系统需与 BPC 交换权限或字段；L1 平台开始按编号下发授权；L2 需要按编号对齐主数据。
