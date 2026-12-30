# L3-BPC-SPEC-011 主数据 — 预算明细子项

- 关联需求：L3-BPC-REQ-007 主数据-预算明细子项 v1.1
- 关联规格：L3-BPC-SPEC-010 主数据-预算行项目 v1.1
- 状态：草稿（待评审）
- 版本：v1.1
- 日期：2026-12-27
- 技术栈：Node.js 22 + Express + mysql2/promise + zod；MySQL 8.0；Vue 3 + TypeScript + Pinia + Element Plus
- 文档约束：本文未评审通过前，禁止进入预算明细子项业务编码、数据库迁移或锁文件变更。

---

## 一、目标与范围

### 1.1 目标

为预算编制（SPEC-006 待落地）提供**预算明细子项**主数据，使编制单据的金额可下钻到子项粒度；子项与维度库、费用标准库只引用 ID，不级联维护。

### 1.2 本期实施（P0）

- `budget_sub_items` 表：行项目 1-N 子项
- 子项 CRUD + 启停 + 分页列表
- 权限点 `subItem:read / create / update / status / delete`，迁移 018 种子化
- 前端「主数据管理 → 预算明细子项」页面，按 `docs/prototype/budget-sub-item.html` 实现
- 写操作审计（`module='master.sub-item'`）

### 1.3 不在本期

- 维度库 / 费用标准库的独立维护页面
- 子项与编制单据的实例化（SPEC-006）
- 子项批量导入 / 导出 / 拖拽排序

---

## 二、关键设计决策

1. **行项目 1-N 子项**：子项必须挂在某个 `budget_line_templates` 下，不允许跨行项目移动。
2. **编码租户内唯一**：`code` 全局唯一（不依赖行项目前缀），创建后不可改。
3. **填报方式三态**：`standard` 标准控制 / `manual` 手工填报 / `pending` 待定；默认 `pending`。
4. **标准控制必须挂接标准**：`fill_mode='standard'` 时 `standard_id` 必填；其他模式 `standard_id` 必须为 NULL。
5. **维度引用**：`dims` 字段存 JSON 数组（如 `["REGION","RANK"]`），本期维度库未建表，仅存编码字符串；后续维度库落地后做迁移。
6. **被引用即锁定**：`referenced=1` 的子项不能停用、不能删除，只能编辑基础信息。`referenced` 由 SPEC-006 编制模块反写。
7. **审计同事务**：写操作与审计在同一 connection 提交。
8. **字段级权限四维模型**：每个字段独立配置「查看 / 脱敏 / 编辑 / 导出」；未配置字段默认拒绝；后端 list/detail 过滤行、create/update 校验白名单；前端列表/表单按权限渲染。详见 §5.5。

---

## 三、领域模型

```text
BudgetSubItem {
  id, tenantId,
  lineTemplateId,                // FK → budget_line_templates.id
  code,                          // 租户内唯一，创建后不可改
  name,
  unit,                          // 计量单位（元/晚、元/次、元/天、元/人·月、元/月、元/年）
  fillMode: 'standard' | 'manual' | 'pending',
  dims: string[],                // 关联维度编码数组，如 ["REGION","RANK"]
  standardId,                    // 可选，费用标准 ID（仅 standard 模式必填）
  required: boolean,             // 是否必填子项
  inTotal: boolean,              // 是否参与行项目合计
  status: 'enabled' | 'disabled',
  referenced: boolean,           // 是否被预算编制引用
  sortOrder,
  description,
  createdAt, updatedAt, createdBy, updatedBy
}
```

---

## 四、数据模型

### 4.1 `budget_sub_items`

| 字段 | 类型 | 约束 | COMMENT |
| --- | --- | --- | --- |
| `id` | BIGINT UNSIGNED | PK AUTO_INCREMENT | 子项主键 |
| `tenant_id` | BIGINT UNSIGNED | NOT NULL, FK→tenants | 所属租户ID |
| `line_template_id` | BIGINT UNSIGNED | NOT NULL, FK→budget_line_templates | 所属行项目ID |
| `code` | VARCHAR(50) | NOT NULL | 子项编码，租户内唯一，创建后不可改 |
| `name` | VARCHAR(100) | NOT NULL | 子项名称，如住宿费 |
| `unit` | VARCHAR(20) | NOT NULL | 计量单位 |
| `fill_mode` | VARCHAR(16) | NOT NULL DEFAULT 'pending' | 填报方式：standard/manual/pending |
| `dims` | JSON | NULL | 关联维度编码数组，如 ["REGION","RANK"] |
| `standard_id` | BIGINT UNSIGNED | NULL | 可选关联费用标准ID，仅 standard 模式必填 |
| `required` | TINYINT(1) | NOT NULL DEFAULT 0 | 是否必填子项：1是/0否 |
| `in_total` | TINYINT(1) | NOT NULL DEFAULT 1 | 是否参与行项目合计：1是/0否 |
| `status` | VARCHAR(16) | NOT NULL DEFAULT 'enabled' | 状态：enabled/disabled |
| `referenced` | TINYINT(1) | NOT NULL DEFAULT 0 | 是否被预算编制引用：1是/0否 |
| `sort_order` | INT | NOT NULL DEFAULT 0 | 列表排序值 |
| `description` | VARCHAR(500) | NULL | 子项说明 |
| `created_by` / `updated_by` | BIGINT UNSIGNED | NULL | 创建人 / 最后修改人 |
| `created_at` / `updated_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP / ON UPDATE | |

**索引 / 约束**：
- `uk_budget_sub_items_tenant_code (tenant_id, code)`
- `uk_budget_sub_items_tenant_id (tenant_id, id)`
- `idx_budget_sub_items_line (tenant_id, line_template_id)`
- `idx_budget_sub_items_status (tenant_id, status)`
- `chk_budget_sub_items_fill_mode CHECK (fill_mode IN ('standard','manual','pending'))`
- `chk_budget_sub_items_status CHECK (status IN ('enabled','disabled'))`
- `chk_budget_sub_items_standard CHECK ((fill_mode = 'standard' AND standard_id IS NOT NULL) OR (fill_mode != 'standard' AND standard_id IS NULL))`
- `fk_budget_sub_items_tenant → tenants(id)`
- `fk_budget_sub_items_line → budget_line_templates(id)`

### 4.2 权限种子（迁移 018）

| code | 模块 | 说明 |
| --- | --- | --- |
| `subItem:read` | `master.sub-item` | 查看预算明细子项 |
| `subItem:create` | `master.sub-item` | 新建子项 |
| `subItem:update` | `master.sub-item` | 修改子项基础信息 |
| `subItem:status` | `master.sub-item` | 启用/停用子项 |
| `subItem:delete` | `master.sub-item` | 删除子项（仅未引用） |

菜单 code：`master.sub-items`，挂在 `master.data` 模块下，sort_order = 20。

---

## 五、接口契约

> 统一前缀 `/api/master/sub-items`；全部走 `authenticate` + `tenantContext` + `requirePermission`。

### 5.1 按行项目查询子项列表

```
GET /api/master/sub-items?lineTemplateId=1&page=1&pageSize=20&keyword=&status=
```

- 权限：`subItem:read`
- `lineTemplateId` 必填
- 响应 `data`：`{ items: BudgetSubItem[], total, page, pageSize }`

### 5.2 详情

```
GET /api/master/sub-items/:id
```

- 权限：`subItem:read`

### 5.3 新建

```
POST /api/master/sub-items
body: { lineTemplateId, code, name, unit, fillMode, dims?, standardId?, required?, inTotal?, sortOrder?, description? }
```

- 权限：`subItem:create`
- 校验：
  - `code`：trim + 大写，2–50 位字母数字短横线，租户内唯一
  - `name`：1–100 字
  - `unit`：枚举（元/晚、元/次、元/天、元/人·月、元/月、元/年）
  - `fillMode`：standard/manual/pending
  - `dims`：字符串数组，每个 1–30 字大写字母数字下划线
  - `standardId`：fillMode='standard' 时必填；其他模式必须为 null
  - `lineTemplateId` 必须存在且属于本租户
- 审计：`master.sub-item.create`

### 5.4 修改

```
PUT /api/master/sub-items/:id
body: { name, unit, fillMode, dims?, standardId?, required?, inTotal?, sortOrder?, description? }
```

- 权限：`subItem:update`
- `code` / `lineTemplateId` 不可改（body 带这些字段时忽略）
- 校验同新建
- 审计：`master.sub-item.update`

### 5.5 启用/停用

```
POST /api/master/sub-items/:id/status
body: { status: 'enabled' | 'disabled' }
```

- 权限：`subItem:status`
- `referenced=1` 且 `status='disabled'` 时拒绝（1104）
- 审计：`master.sub-item.status`，detail={from,to}

### 5.6 删除

```
DELETE /api/master/sub-items/:id
```

- 权限：`subItem:delete`
- `referenced=1` 时拒绝（1105）
- 审计：`master.sub-item.delete`

### 5.7 错误码（追加）

| code | HTTP | 常量 | 含义 |
| --- | --- | --- | --- |
| 1131 | 404 | `SUB_ITEM_NOT_FOUND` | 子项不存在或不属于本租户 |
| 1132 | 409 | `SUB_ITEM_CODE_DUPLICATE` | 子项编码租户内重复 |
| 1133 | 400 | `SUB_ITEM_STANDARD_REQUIRED` | 标准控制模式必须挂接费用标准 |
| 1134 | 400 | `SUB_ITEM_STANDARD_FORBIDDEN` | 手工/待定模式不允许挂接费用标准 |
| 1135 | 409 | `SUB_ITEM_REFERENCED_LOCKED` | 子项已被引用，不能停用或删除 |
| 1136 | 400 | `SUB_ITEM_LINE_TEMPLATE_INVALID` | 所属行项目不存在 |
| 1137 | 403 | `FIELD_EDIT_FORBIDDEN` | 字段权限拦截：请求体包含白名单之外的字段 |

### 5.8 字段级权限模型

主数据两个菜单（`master.line-templates`、`master.sub-items`）启用字段级权限，每个字段四维授权。

#### 5.8.1 维度定义

| 维度 | 列名 | 作用 |
| --- | --- | --- |
| 查看 | `can_view` | false 时该字段在 list/detail 响应中被删除，前端列表/表单不渲染 |
| 脱敏 | `can_mask` | true 时该字段值脱敏（保留首 2 尾 2，中间 `*`），可叠加在 canView=true 之上 |
| 编辑 | `can_edit` | false 时该字段在 create/update 请求体中禁止出现，前端输入框 disabled |
| 导出 | `can_export` | false 时导出接口不包含该字段（导出接口待 SPEC-006 落地后启用） |

#### 5.8.2 判定规则

- 菜单未 seed `permission_fields`：不启用字段权限模型，所有接口放行（向后兼容）。
- 菜单已 seed 字段目录：默认拒绝。角色未配置字段授权等同于 `canView=false / canEdit=false`。
- 超管：所有字段全权限。
- 单角色：按 `role_field_permissions` 中该角色的授权记录判定。
- 多角色且无超管：拒绝（与功能权限模型一致）。
- 系统字段（`id / tenantId / createdAt / updatedAt / createdBy / updatedBy`）始终放行，不参与校验。

#### 5.8.3 后端拦截点

| 拦截点 | 实现 |
| --- | --- |
| `POST /line-templates` `PATCH /line-templates/:id` `POST /sub-items` `PUT /sub-items/:id` | `requireFieldEdit(menuCode)` 中间件，请求体字段必须在白名单内，否则抛 `1137 FIELD_EDIT_FORBIDDEN` |
| `GET /line-templates` `GET /line-templates/:id` `GET /sub-items` `GET /sub-items/:id` | service 层 `fieldPermissionService.applyToItems(tenantId, userId, menuCode, items)`：canView=false 删除字段、canMask=true 脱敏 |
| `GET /api/auth/me` | 返回 `effectiveFieldPermissions` 数组，前端据此控制渲染 |

#### 5.8.4 前端 UX

| 维度 | 列表 | 表单 |
| --- | --- | --- |
| canView=false | 列头 + 单元格不渲染 | 整个 `form-row`（含 label + 输入框）不渲染 |
| canMask=true | 显示脱敏值 | 显示脱敏值 + 输入框 disabled |
| canEdit=false | — | 输入框 disabled + 灰底灰字 + `cursor: not-allowed` |
| canEdit=true | — | 正常可填 |

`submitForm` 只提交当前用户 `canEdit=true` 的字段，避免后端拦截。

#### 5.8.5 涉及文件

- `server/src/utils/field-mask.js`：脱敏函数
- `server/src/services/field-permission.service.js`：`getEditableFields` / `applyToItems`
- `server/src/middlewares/require-field-edit.js`：写接口拦截
- `server/src/services/profile.service.js`：`/api/auth/me` 返回 `effectiveFieldPermissions`
- `client/src/stores/permission.ts`：`canViewField / canEditField` 查询
- `client/src/views/system/LineTemplatesView.vue` / `SubItemsView.vue`：列表与表单按权限渲染
- `client/src/assets/styles/system.scss`：禁用样式（灰底 `#f5f7fa`、灰字 `#909399`、`cursor: not-allowed`）

---

## 六、前端页面

### 6.1 路由与菜单

- 路由：`/master/sub-items`
- 菜单：「主数据管理」分组下新增子项「预算明细子项」（`master.nav.subItems`）
- 权限：`subItem:read`

### 6.2 页面结构（按原型 `budget-sub-item.html`）

- **左侧**：行项目树（无分组标题行、不显示 `enableSub=false` 的行项目）；每个节点显示名称 + 子项数量 badge；顶部搜索框
- **右侧**：
  - 头部：当前行项目名 + 子项总数
  - 工具栏：搜索框（编码或名称）+ 查询 + 重置 + 新增子项
  - 表格列：选择框 / 编码 / 名称（含必填 * 与单位）/ 填报方式 / 关联维度（tag）/ 费用标准 / 状态（可点击切换，已引用锁定）/ 操作（编辑 + 删除；已引用只显示编辑 + 「已被引用」）
  - 分页
- **新增/编辑弹窗**：所属行项目（只读）、编码（编辑态只读）、名称、单位下拉、关联维度 chip 多选、填报方式下拉、费用标准下拉（仅 standard 模式显示）、必填 checkbox、参与合计 checkbox
- **状态切换 / 删除确认弹窗**

### 6.3 权限点控制

- 新增按钮：`subItem:create`
- 编辑按钮：`subItem:update`
- 状态切换：`subItem:status`
- 删除按钮：`subItem:delete`

### 6.4 三语

zh-CN 完整翻译，zh-TW / en-US 同步补齐。

---

## 七、测试要点

| 编号 | 场景 | 预期 |
| --- | --- | --- |
| T-1 | 新建：合法字段（standard + standardId） | 201，落库成功，审计同事务 |
| T-2 | 新建：standard 模式但 standardId 为空 | 400 / 1108 |
| T-3 | 新建：manual 模式但传了 standardId | 400 / 1109 |
| T-4 | 新建：code 重复 | 409 / 1106 |
| T-5 | 新建：lineTemplateId 不存在 | 400 / 1136 |
| T-6 | 修改：尝试改 code / lineTemplateId | 字段被忽略，其他正常更新 |
| T-7 | 停用：referenced=1 | 409 / 1135 |
| T-8 | 删除：referenced=1 | 409 / 1135 |
| T-9 | 删除：referenced=0 | 物理删除，审计 |
| T-10 | 列表：按 lineTemplateId 过滤 | 只返回该行项目下的子项 |
| T-11 | 列表：keyword 模糊匹配编码/名称 | 命中返回 |
| T-12 | 权限：无 subItem:read | 403 |
| T-13 | 租户隔离：跨租户查子项 | 404 / 1131 |
| T-14 | 审计：每个写操作都有记录 | audit_logs 行数与业务操作数一致 |
| T-15 | 字段权限：canView=false 字段 | 列表响应中该字段被删除；前端列表/表单不渲染 |
| T-16 | 字段权限：canMask=true 字段 | 列表/detail 返回值脱敏（首 2 尾 2 保留） |
| T-17 | 字段权限：canEdit=false 字段提交 | 403 / 1137，错误消息列出被拒字段 |
| T-18 | 字段权限：未配置字段（菜单已 seed） | 视为 canView=false / canEdit=false |
| T-19 | 字段权限：超管 | 所有字段全权限，跳过校验 |
| T-20 | 字段权限：菜单未 seed 字段目录 | 字段模型不启用，所有接口放行 |
| T-21 | 字段权限：状态字段纳入控制 | status 列按 canView 渲染 |

---

## 八、迁移编号

| 编号 | 内容 |
| --- | --- |
| 018 | `budget_sub_items` 建表 + 权限种子（`subItem:*`）+ down 脚本 |
| 019 | `budget_line_templates` 加 `enable_sub` 列（行项目启用明细子项开关） |
| 020 | `permission_fields` 种子：主数据两个菜单的字段目录 |

---

## 九、变更记录

| 版本 | 日期 | 变更 |
| --- | --- | --- |
| v1.0 | 2026-12-27 | 初稿 |
| v1.1 | 2026-12-27 | 新增 §5.8 字段级权限模型；修正错误码段为 1131-1137；补充测试要点 T-15 ~ T-21；补充迁移 019/020 |
