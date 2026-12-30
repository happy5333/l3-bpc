# L3-BPC-SPEC-012 主数据 — 预算维度维护

- 关联需求：L3-BPC-REQ-008 主数据-预算维度维护 v1.0
- 关联规格：L3-BPC-SPEC-011 主数据-预算明细子项（§5.8 字段级权限模型、§1.3 维度库遗留项）
- 状态：草稿（待评审）
- 版本：v1.0
- 日期：2026-12-28
- 技术栈：Node.js 22 + Express + mysql2/promise + zod；MySQL 8.0；Vue 3 + TypeScript + Pinia + Element Plus
- 原型：`docs/prototype/预算维度维护_V001.html`

---

## 一、设计要点

1. **两级实体**：维度（`budget_dimensions`）1–N 成员（`budget_dimension_members`）。
2. **维度只增不改**：原型未提供编辑/删除入口，本版仅实现「新增 + 列表」。维度编码创建后不可修改。
3. **成员可增删改启停**：成员编码创建后不可改；名称、上级、状态可改。
4. **层级最多两层**：维度 `has_level=1` 时成员才有 `parent_id`，且上级必须是同维度顶级成员。
5. **引用保护**：子项通过 `budget_sub_items.dims`（JSON 数组，存维度编码）引用维度。维度被引用时，其成员禁止删除，仅可停用。
6. **子项联动**：子项页维度候选改为调用本模块接口，删除前端 `DIM_LIB` 常量。
7. **字段级权限**：接入 SPEC-011 §5.8 四维模型，字段 code 与物理列名完全一致。
8. **左右对齐**：`.side-head` 与 `.main-head` 同为 50px，底边线严格水平对齐。

---

## 二、数据模型

### 2.1 `budget_dimensions`（维度）

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `id` | BIGINT UNSIGNED AI | 主键 |
| `tenant_id` | BIGINT UNSIGNED | 租户 |
| `code` | VARCHAR(30) | 维度编码，租户内唯一，创建后不可改 |
| `name` | VARCHAR(50) | 维度名称，如「地区」 |
| `has_level` | TINYINT(1) | 是否有层级：1 支持上下级 / 0 单层 |
| `note` | VARCHAR(200) | 说明，可空 |
| `sort_order` | INT | 列表排序 |
| `created_by` / `updated_by` | BIGINT UNSIGNED | 操作人 |
| `created_at` / `updated_at` | DATETIME | 时间戳 |

唯一键：`uk_budget_dimensions_tenant_code (tenant_id, code)`、`uk_budget_dimensions_tenant_id (tenant_id, id)`。
CHECK：`code REGEXP '^[A-Z][A-Z0-9_]{1,29}$'`。

> 注意：维度表 `code` / `name` 与成员表 `member_code` / `member_name` 列名差异化，目的是让 `permission_fields.code` 在**同一菜单内唯一**并与物理列名完全一致（`code_naming.md` §二.3）。

### 2.2 `budget_dimension_members`（维度成员）

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `id` | BIGINT UNSIGNED AI | 主键 |
| `tenant_id` | BIGINT UNSIGNED | 租户 |
| `dimension_id` | BIGINT UNSIGNED | 所属维度 |
| `member_code` | VARCHAR(50) | 成员编码，维度内唯一，创建后不可改 |
| `member_name` | VARCHAR(100) | 成员名称 |
| `parent_id` | BIGINT UNSIGNED NULL | 上级成员，仅层级维度使用；必须为同维度顶级成员 |
| `status` | VARCHAR(16) | `enabled` / `disabled` |
| `sort_order` | INT | 排序 |
| `created_by` / `updated_by` | BIGINT UNSIGNED | 操作人 |
| `created_at` / `updated_at` | DATETIME | 时间戳 |

唯一键：`uk_budget_dimension_members_tenant_dim_code (tenant_id, dimension_id, member_code)`。
外键：`dimension_id → budget_dimensions(id)` ON DELETE CASCADE；`parent_id → budget_dimension_members(id)` ON DELETE RESTRICT。

### 2.3 引用关系

```
budget_line_templates 1─N budget_sub_items ──(dims JSON: ["REGION","RANK"])──▶ budget_dimensions.code
budget_dimensions 1─N budget_dimension_members
                        └─ parent_id → budget_dimension_members.id（最多两层）
```

引用计数 SQL（禁止 `SELECT *`，使用 `JSON_CONTAINS`）：

```sql
SELECT COUNT(*) AS total FROM budget_sub_items
 WHERE tenant_id = ? AND JSON_CONTAINS(dims, JSON_QUOTE(?))
```

### 2.4 初始数据（迁移 021 内置）

按原型内置 6 个维度与其成员，保证存量子项的 `dims` 编码仍可解析：

| 维度编码 | 名称 | 层级 | 成员数 |
| --- | --- | --- | --- |
| `REGION` | 地区 | 是 | 7（华东/上海/杭州/南京/华南/广州/深圳） |
| `RANK` | 职级 | 否 | 7（P3–P9） |
| `CITY` | 城市等级 | 否 | 4（一线/新一线/二三线/其他） |
| `DEPT` | 部门 | 是 | 6（财务中心/财务核算部/人力资源中心/薪酬福利组/市场营销中心/客房部） |
| `POST` | 岗位 | 否 | 6（财务总监/预算主管/预算专员/销售岗/后台岗/管理岗） |
| `CAT` | 费用类别 | 否 | 5（住宿/交通/餐饮/洗衣/办公） |

---

## 三、接口契约

前缀 `/api/master/dimensions`，全部经 `authenticate` + `tenantContext`。响应统一 `{ code: 0, message: 'ok', data }`。

### 3.1 `GET /api/master/dimensions` — 维度列表

权限：`dimension:read`

Query：`keyword`（可选，匹配 code/name，≤50）。

响应 `data`：

```json
{
  "items": [
    {
      "id": 1, "code": "REGION", "name": "地区", "hasLevel": true,
      "note": null, "sortOrder": 10, "memberCount": 7,
      "referencedCount": 2, "referencedBy": ["住宿费", "交通费"],
      "createdAt": "...", "updatedAt": "..."
    }
  ],
  "total": 6
}
```

- `memberCount`：该维度成员总数（子查询 COUNT）。
- `referencedCount` / `referencedBy`：引用该维度的子项数量与前 5 个名称。
- 不分页（维度数量有限，上限 200）。

### 3.2 `POST /api/master/dimensions` — 新增维度

权限：`dimension:create` + 字段编辑白名单 `master.dimensions`

Body：

```json
{ "code": "CHANNEL", "name": "渠道", "hasLevel": false, "note": "选填" }
```

校验：`code` 正则 `^[A-Z][A-Z0-9_]{1,29}$`（服务端自动 `toUpperCase`）；`name` 1–50；`note` ≤200。

成功：`201`，`data` 为新建维度对象。重复编码 → `409 / 1142`。

### 3.3 `GET /api/master/dimensions/:id/members` — 成员列表

权限：`dimension:read`

Query：`page`（默认 1）、`pageSize`（默认 20，上限 100）、`keyword`（匹配 member_code/member_name）、`status`（`all|enabled|disabled`）。

响应 `data`：

```json
{
  "items": [
    {
      "id": 2, "dimensionId": 1, "memberCode": "REG-0101", "memberName": "上海",
      "parentId": 1, "parentName": "华东", "status": "enabled", "sortOrder": 20
    }
  ],
  "total": 7, "page": 1, "pageSize": 20
}
```

- 默认按 `sort_order ASC, id ASC` 排序。
- 维度不存在或跨租户 → `404 / 1141`。

### 3.4 `POST /api/master/dimensions/:id/members` — 新增成员

权限：`dimension:create` + 字段白名单

Body：

```json
{ "memberCode": "REG-03", "memberName": "华北", "parentId": null, "status": "enabled" }
```

校验：
- `memberCode` `^[A-Za-z0-9-]{2,50}$`，维度内唯一；
- `memberName` 1–100；
- `parentId` 非空时必须：① 维度 `has_level=1`；② 上级属于同维度；③ 上级 `parent_id IS NULL`（只允许两层）；否则 `400 / 1146`。

成功：`201`。编码重复 → `409 / 1145`。

### 3.5 `PATCH /api/master/dimensions/:id/members/:memberId` — 编辑成员

权限：`dimension:update` + 字段白名单

Body（全部可选，仅提交有编辑权限的字段）：

```json
{ "memberName": "华北", "parentId": 1, "status": "disabled" }
```

- `memberCode` 不在 schema 中，传入被 zod 拒绝（`code` 创建后不可改）。
- 校验上级规则同 3.4；`parentId` 不得等于自身 id（`400 / 1146`）。

### 3.6 `POST /api/master/dimensions/:id/members/:memberId/status` — 启停成员

权限：`dimension:status`

Body：`{ "status": "enabled" }`

成功：`200`。成员不存在 → `404 / 1144`。

### 3.7 `DELETE /api/master/dimensions/:id/members/:memberId` — 删除成员

权限：`dimension:delete`

规则：
1. 维度被任一子项引用（`referencedCount > 0`）→ `409 / 1143`，消息含子项名称。
2. 成员存在下级 → `409 / 1147`。
3. 否则物理删除。

成功：`200`，`data = { id }`。

---

## 四、错误码

| code | HTTP | 常量 | 含义 |
| --- | --- | --- | --- |
| 1141 | 404 | `BUDGET_DIMENSION_NOT_FOUND` | 维度不存在或不属于本租户 |
| 1142 | 409 | `BUDGET_DIMENSION_CODE_DUPLICATE` | 维度编码租户内重复 |
| 1143 | 409 | `BUDGET_DIMENSION_REFERENCED_LOCKED` | 维度已被子项引用，成员不可删除 |
| 1144 | 404 | `BUDGET_DIMENSION_MEMBER_NOT_FOUND` | 成员不存在 |
| 1145 | 409 | `BUDGET_DIMENSION_MEMBER_CODE_DUPLICATE` | 成员编码维度内重复 |
| 1146 | 400 | `BUDGET_DIMENSION_PARENT_INVALID` | 上级成员不合法（跨维度/非顶级/自身/单层维度） |
| 1147 | 409 | `BUDGET_DIMENSION_MEMBER_HAS_CHILDREN` | 成员存在下级，不可删除 |

字段权限拦截沿用 `1137 FIELD_EDIT_FORBIDDEN`。

---

## 五、分层实现

| 层 | 文件 | 职责 |
| --- | --- | --- |
| routes | `server/src/routes/master.routes.js` | 7 条路由映射，绑定权限与 zod schema |
| controllers | `server/src/controllers/system/budget-dimension.controller.js` | 提取参数、调用 service、返回 `{code,message,data}` |
| services | `server/src/services/system/budget-dimension.service.js` | 上级合法性、引用保护、审计同事务 |
| repositories | `server/src/repositories/budget-dimension.repository.js` | 全部 SQL；返回领域对象 |
| schemas | `server/src/schemas/system/budget-dimension.schema.js` | zod 校验 |
| container | `server/src/container.js` | 注入 `budgetDimensionService` |

依赖方向：routes → controllers → services → repositories，禁止反向。

---

## 六、权限目录

### 6.1 菜单

`permission_menus` 新增：`code='master.dimensions'`，`name_key='permissionCatalog.menu.dimensions'`，`sort_order=30`，模块 `master.data`。

### 6.2 权限点（`permission_actions`）

| code | name_key |
| --- | --- |
| `dimension:read` | `permissionCatalog.action.dimensionRead` |
| `dimension:create` | `permissionCatalog.action.dimensionCreate` |
| `dimension:update` | `permissionCatalog.action.dimensionUpdate` |
| `dimension:status` | `permissionCatalog.action.dimensionStatus` |
| `dimension:delete` | `permissionCatalog.action.dimensionDelete` |

### 6.3 字段目录（`permission_fields`，code 与物理列名一致）

| code | name_key | 说明 |
| --- | --- | --- |
| `code` | `permissionCatalog.field.dimensionCode` | 维度编码 |
| `name` | `permissionCatalog.field.dimensionName` | 维度名称 |
| `has_level` | `permissionCatalog.field.dimensionHasLevel` | 是否有层级 |
| `note` | `permissionCatalog.field.dimensionNote` | 说明 |
| `member_code` | `permissionCatalog.field.dimensionMemberCode` | 成员编码 |
| `member_name` | `permissionCatalog.field.dimensionMemberName` | 成员名称 |
| `parent_id` | `permissionCatalog.field.dimensionParentId` | 上级成员 |
| `status` | `permissionCatalog.field.dimensionMemberStatus` | 状态 |

---

## 七、前端结构

| 文件 | 内容 |
| --- | --- |
| `client/src/api/system/dimensions.ts` | `listDimensions / createDimension / listDimensionMembers / createDimensionMember / updateDimensionMember / updateDimensionMemberStatus / deleteDimensionMember` |
| `client/src/types/system.ts` | `BudgetDimension`、`BudgetDimensionMember` |
| `client/src/views/system/DimensionsView.vue` | 左维度库 + 右成员表 + 3 个弹窗 |
| `client/src/router/index.ts` | `/master/dimensions`，`tabKey='master-dimensions'`，权限 `dimension:read` |
| `client/src/config/navigation.ts` | 主数据分组新增「预算维度维护」 |
| `client/src/views/system/SubItemsView.vue` | 删除 `DIM_LIB` 常量，改为 `listDimensions()` 加载 |

### 7.1 布局对齐（REQ-008 AC-13）

```
.side-head  { height: 50px; box-sizing: border-box; border-bottom: 1px solid #f2f6fc }
.main-head  { height: 50px; box-sizing: border-box; border-bottom: 1px solid #f2f6fc }
```

两栏均 `display:flex`，父容器 `gap:12px`，`height:100%`。标题栏底边线 y 坐标一致。

> 注意：右侧标题栏内含 30px 刷新按钮，若用 `min-height` 会因内边距叠加变成 51px，与左侧 50px 错开 1px。
> 因此两栏标题栏统一用固定 `height:50px` + `padding:0 16px`（垂直居中由 `align-items:center` 保证），
> 而不是 `min-height` + 上下 padding。

### 7.2 交互要点

- 左侧维度切换 → `state.page=1` 并重载成员。
- 新增维度成功 → 自动选中新维度、成员表为空。
- 成员编码在编辑模式下 `disabled`（灰底 `#f5f7fa`、`cursor:not-allowed`）。
- 状态列点击 → 二次确认弹窗。
- 删除被引用维度成员 → 直接 `ElMessage.warning`，不弹确认框（与原型一致）。
- 字段权限：`v-if="permission.canViewField('master.dimensions', field)"` + `:disabled="!permission.canEditField(...)"`。

---

## 八、测试要点

| 编号 | 场景 | 期望 |
| --- | --- | --- |
| T-1 | 维度列表 | 返回 6 个内置维度，`memberCount` 正确 |
| T-2 | 新增维度：编码小写 | 服务端转大写后通过 |
| T-3 | 新增维度：编码以数字开头 | 400 / 1001（zod） |
| T-4 | 新增维度：编码重复 | 409 / 1142 |
| T-5 | 成员列表：维度不存在 | 404 / 1141 |
| T-6 | 成员列表：keyword 过滤 | 只返回命中的成员 |
| T-7 | 成员列表：status=disabled | 只返回停用成员 |
| T-8 | 新增成员：编码重复（同维度） | 409 / 1145 |
| T-9 | 新增成员：不同维度同编码 | 201（唯一键含 dimension_id） |
| T-10 | 新增成员：单层维度传 parentId | 400 / 1146 |
| T-11 | 新增成员：上级是二级成员 | 400 / 1146 |
| T-12 | 编辑成员：传 memberCode | 400（schema 拒绝未知字段或忽略） |
| T-13 | 编辑成员：parentId = 自身 id | 400 / 1146 |
| T-14 | 启停成员 | 200，status 变更并落审计 |
| T-15 | 删除成员：维度被引用 | 409 / 1143 |
| T-16 | 删除成员：有下级 | 409 / 1147 |
| T-17 | 删除成员：正常 | 200，物理删除 |
| T-18 | 租户隔离 | 跨租户 404 / 1141 |
| T-19 | 权限：无 dimension:read | 403 |
| T-20 | 字段权限：canView=false | "列表响应中该字段被删除 |
| T-21 | 字段权限：canEdit=false 提交 | 403 / 1137 |
| T-22 | 审计 | 每个写操作一条 `master.dimension` 记录 |
| T-23 | 子项页维度候选 | 来自接口，含新增维度 |

---

## 九、迁移编号

| 编号 | 内容 |
| --- | --- |
| 021 | `budget_dimensions` + `budget_dimension_members` 建表；权限菜单/权限点/字段目录种子；6 维度 + 35 成员内置数据；down 脚本 |

---

## 十、变更记录

| 版本 | 日期 | 变更 |
| --- | --- | --- |
| v1.0 | 2026-12-28 | 初稿：数据模型、7 接口、7 错误码、字段权限、布局对齐、23 条测试要点 |
