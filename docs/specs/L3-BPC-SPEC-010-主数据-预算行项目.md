# L3-BPC-SPEC-010 主数据 — 预算行项目

- 关联需求：L3-BPC-REQ-004 系统管理 v1.1（主数据为预留模块）、L3-BPC-REQ-005 角色权限配置 v1.0（数据范围与业务维度）
- 关联规格：L3-BPC-SPEC-004 系统管理 v1.4（组织、预算周期、审计同事务）、L3-BPC-SPEC-005 角色权限配置 v1.7（`business_dimensions`）
- 状态：草稿（待评审）
- 版本：v1.1
- 日期：2026-12-22
- 技术栈：Node.js 22 + Express + mysql2/promise + zod；MySQL 8.0；Vue 3 + TypeScript + Pinia + Element Plus
- 文档约束：本文未评审通过前，禁止进入预算行项目业务编码、数据库迁移或锁文件变更。

---

## 一、目标与范围

### 1.1 目标

1. 为预算编制（L3-BPC-SPEC-006）提供**预算行项目**主数据：编制单据的每一行都是"预算行项目 × 组织 × 周期"三元组的实例，预算行项目是预算金额的归集维度之一。
2. 类比财务科目：预算行项目是预先定义好的标准归集点（如"差旅费"、"软件授权费"、"产品销售收入"），编制时挂到具体部门（财务部/销售部）形成该部门的预算行（"差旅费-财务部"）。
3. 预算行项目本身**不含金额**，金额是编制时按三元组产生的；预算行项目只定义"归集点"的属性（编码、名称、收支类型）。
4. 复用 L3-BPC-SPEC-004 已建立的鉴权骨架、审计同事务写入、统一错误码、统一响应。

### 1.2 本期实施范围（P0）

- `budget_line_templates` 表：预算行项目主数据（平铺列表，无层级）。
- 预算行项目的新建、编辑、启用/停用、分页列表、详情查询。
- 预算行项目与预算类型（收入/成本/工资/费用/统计）的标注。
- 预算行项目与财务科目的可选关联（为后续"预算 vs 实际"取实际数预留）。
- 写操作同事务写审计日志（`module='master.line-template'`，动作 `master.line-template.create/update/status`）。
- 权限点 `lineTemplate:read / lineTemplate:create / lineTemplate:update / lineTemplate:status`，迁移 017 种子化进权限目录。
- 前端「主数据 → 预算行项目」页面（列表 + 抽屉表单），替换占位路由 `placeholder/master-data` 中的行项目子页。

### 1.3 明确不在本期实施

- 科目主数据、供应商主数据、客户主数据（后续 SPEC 补丁）。
- 预算行项目的批量导入 / 导出 Excel。
- 预算行项目与编制单据（L3-BPC-SPEC-006）的联动写入——本期只保证预算行项目被引用时的存在性校验，不写业务单据。
- 预算行项目的物理删除（仅停用）。
- 编制时"预算行项目 × 组织 × 周期"三元组的实例化逻辑（SPEC-006 所有）。

### 1.4 阻断声明

| 阻断项 | 本期可以做 | 严禁做 | 解除条件 |
| --- | --- | --- | --- |
| L3-BPC-SPEC-006 未评审 | 定义预算行项目被单据引用时的存在性接口边界 | 在预算行项目表内反写"已用预算金额" | SPEC-006 评审通过 |
| 财务科目主数据未建 | 预留 `subject_code` 字段（可选） | 在预算行项目表内自行实现科目校验 | 科目主数据 SPEC 落地 |
| 单租户假设 | 全部表预留 `tenant_id` 并固定默认租户 | 提供租户切换、跨租户查询 | 多租户运营平台立项 |

---

## 二、现状与差距

### 2.1 已核实的现有能力

| 区域 | 当前源码事实 | 复用方式 |
| --- | --- | --- |
| 鉴权骨架 | `authenticate` + `tenantContext` + `requirePermission` + `validateRequest` | 直接复用 |
| 组织 | `organizations` 邻接表 + `(tenant_id, id)` 复合唯一键 | 编制时引用（SPEC-006） |
| 预算周期 | `budget_cycles` + 唯一当前周期守卫 | 编制时引用（SPEC-006） |
| 审计 | `audit_logs` 同事务写入 | 预算行项目写操作复用 |
| 权限目录 | `permission_actions` 种子表（迁移 011） | 新增 4 个权限点（迁移 017） |
| 错误码 | `utils/errors.js` 1001–1020 | 追加预算行项目相关码（见 §六） |
| 迁移编号 | 已用 001–016 | 本规格占用 **017** |

### 2.2 当前不存在、不得虚构的能力

- 无 `budget_line_templates` 表、无 `/api/master/**` 路由、无预算行项目前端页面。
- 财务科目主数据不存在，本期用 `subject_code` 字符串字段预留，不建外键。

---

## 三、关键设计决策

1. **预算行项目 = 标准归集点**：预算行项目是预先定义好的标准归集点（如"差旅费"），编制时挂到具体部门形成该部门的预算行；预算行项目本身不含金额。
2. **平铺列表（无层级）**：所有预算行项目都是平级的，不分大类/明细；用 `budget_type`（收入/成本/工资/费用/统计）字段区分类型。
3. **预算类型必填**：每个预算行项目必须标注 `budget_type: 'revenue' | 'cost' | 'salary' | 'expense' | 'stat'`（5 选 1）；统计类仅用于归集指标（如人数/工数），不参与金额编制。
4. **编码租户内唯一、创建后不可改**：`code` 沿用 `organizations.code` 模式（租户内唯一、不可改）。
5. **停用即回收**：预算行项目不物理删除，`status='disabled'` 后不可被新编制引用；历史编制中的预算行项目引用保持不变。
6. **可选关联财务科目**：`subject_code` 字段可选（字符串，不建外键），为后续"预算 vs 实际"取实际数预留；本期不校验科目存在性。
7. **审计同事务**：写操作与审计在同一 connection 提交（与 SPEC-004 一致）。

---

## 四、领域模型

```text
BudgetLineTemplate {
  id, tenantId,
  code,                          // 租户内唯一，创建后不可改
  name,                          // 预算行项目名称（如"差旅费"）
  budgetType: 'revenue' | 'cost' | 'salary' | 'expense' | 'stat',  // 预算类型：收入/成本/工资/费用/统计
  status: 'enabled' | 'disabled',
  subjectCode,                   // 可选关联财务科目编码
  description,                   // 说明（可选，≤500 字）
  sortOrder,                     // 列表排序
  createdAt, updatedAt,
  createdBy, updatedBy
}

BudgetLineTemplateListQuery {
  page, pageSize,                 // 默认 20，上限 100
  keyword,                       // 预算行项目编码/名称模糊
  status,                        // all/enabled/disabled
  budgetType,                    // all/revenue/cost/salary/expense/stat
}
```

---

## 五、数据模型（草案）

> 以下为草案，评审通过后才落地为迁移脚本（编号 017）。

### 5.1 `budget_line_templates`

| 字段 | 类型 | 约束 | COMMENT |
| --- | --- | --- | --- |
| `id` | BIGINT UNSIGNED | PK AUTO_INCREMENT | 预算行项目主键 |
| `tenant_id` | BIGINT UNSIGNED | NOT NULL, FK→tenants | 所属租户ID |
| `code` | VARCHAR(50) | NOT NULL | 预算行项目编码，租户内唯一，创建后不可改 |
| `name` | VARCHAR(100) | NOT NULL | 预算行项目名称 |
| `budget_type` | VARCHAR(16) | NOT NULL | 预算类型：revenue/cost/salary/expense/stat |
| `status` | VARCHAR(16) | NOT NULL DEFAULT 'enabled' | 状态：enabled/disabled |
| `subject_code` | VARCHAR(50) | NULL | 可选关联财务科目编码 |
| `description` | VARCHAR(500) | NULL | 预算行项目说明 |
| `sort_order` | INT | NOT NULL DEFAULT 0 | 列表排序值 |
| `created_by` | BIGINT UNSIGNED | NULL | 创建人用户ID |
| `updated_by` | BIGINT UNSIGNED | NULL | 最后修改人用户ID |
| `created_at` / `updated_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP / ON UPDATE |  |

**索引**：
- `uk_budget_line_templates_tenant_code (tenant_id, code)`
- `uk_budget_line_templates_tenant_id (tenant_id, id)`
- `idx_budget_line_templates_tenant_status (tenant_id, status)`
- `idx_budget_line_templates_tenant_budget_type (tenant_id, budget_type)`
- `chk_budget_line_templates_budget_type CHECK (budget_type IN ('revenue','cost','salary','expense','stat'))`
- `chk_budget_line_templates_status CHECK (status IN ('enabled','disabled'))`
- `fk_budget_line_templates_tenant → tenants(id)`

### 5.2 权限种子（迁移 017 追加进 `permission_actions`）

| code | 模块 | 说明 |
| --- | --- | --- |
| `lineTemplate:read` | `master.line-template` | 查看预算行项目 |
| `lineTemplate:create` | `master.line-template` | 新建预算行项目 |
| `lineTemplate:update` | `master.line-template` | 修改预算行项目基础信息 |
| `lineTemplate:status` | `master.line-template` | 启用/停用预算行项目 |

---

## 六、接口契约（草案）

> 统一前缀 `/api/master/line-templates`；全部走 `authenticate` + `tenantContext` + `requirePermission`。
> 统一响应 `{ code, message, data }`。

### 6.1 分页列表

```
GET /api/master/line-templates?page=1&pageSize=20&keyword=&status=&budgetType=
```

- 权限：`lineTemplate:read`
- 响应 `data`：`{ items: BudgetLineTemplate[], total, page, pageSize }`

### 6.2 详情

```
GET /api/master/line-templates/:id
```

- 权限：`lineTemplate:read`
- 响应 `data`：完整 `BudgetLineTemplate`

### 6.3 新建

```
POST /api/master/line-templates
body: { code, name, budgetType, subjectCode?, description?, sortOrder? }
```

- 权限：`lineTemplate:create`
- 校验：
  - `code`：trim + 大写，2–50 位字母数字短横线，租户内唯一
  - `name`：1–100 字
  - `budgetType`：`revenue` / `cost` / `salary` / `expense` / `stat`（5 选 1）
- 成功响应 `data`：新建预算行项目完整对象
- 审计：`master.line-template.create`，`target_id=预算行项目ID`

### 6.4 修改基础信息

```
PUT /api/master/line-templates/:id
body: { name, subjectCode?, description?, sortOrder? }
```

- 权限：`lineTemplate:update`
- **`code` / `budgetType` 不可改**（body 带这些字段时忽略并告警）
- 校验同新建
- 审计：`master.line-template.update`，`target_id=预算行项目ID`

### 6.5 启用/停用

```
POST /api/master/line-templates/:id/status
body: { status: 'enabled' | 'disabled' }
```

- 权限：`lineTemplate:status`
- 审计：`master.line-template.status`，`target_id=预算行项目ID`，`detail={from,to}`

### 6.6 错误码（追加进 `utils/errors.js`）

| code | HTTP | 常量 | 含义 |
| --- | --- | --- | --- |
| 1101 | 409 | `LINE_TEMPLATE_CODE_DUPLICATE` | 预算行项目编码租户内重复 |
| 1102 | 404 | `LINE_TEMPLATE_NOT_FOUND` | 预算行项目不存在或不属于本租户 |

---

## 七、前端页面（草案）

### 7.1 路由与入口

- 路由：`/master/line-templates`（替换 `placeholder/master-data` 中行项目子页）
- 菜单：侧边栏「主数据」→「预算行项目」
- 可见性：`lineTemplate:read` 权限派生

### 7.2 页面结构

- **顶部**：标题 +「新建预算行项目」按钮（`lineTemplate:create`）
- **筛选栏**：关键字（编码/名称）、状态（全部/启用/停用）、预算类型（全部/收入/成本/工资/费用/统计）
- **表格列**：编码、名称、预算类型（tag：收入蓝/成本橙/工资绿/费用红/统计灰）、关联科目、状态、更新时间、操作（编辑 / 启停）
- **抽屉表单**：新建/编辑共用，字段按 §6.3 body；`code` 在编辑态置灰
- **状态切换**：el-popconfirm 二次确认
- **三语**：zh-CN 完整翻译，zh-TW / en-US 占位

---

## 八、测试要点（草案）

| 编号 | 场景 | 预期 |
| --- | --- | --- |
| T-1 | 新建：合法字段 | 201，落库成功，审计同事务 |
| T-2 | 新建：code 重复 | 409 / 1101 |
| T-3 | 新建：budgetType 非法 | 400 |
| T-4 | 修改：尝试改 code / budgetType | 这些字段被忽略，其他正常更新 |
| T-5 | 停用：enabled → disabled | status 更新，审计 detail={from,to} |
| T-6 | 列表：按 budgetType 筛选 | 只返回对应预算类型 |
| T-7 | 列表：按 status 筛选 | 只返回对应状态 |
| T-8 | 详情：完整字段返回 | 含 subjectCode |
| T-9 | 权限：无 `lineTemplate:read` | 403 |
| T-10 | 权限：无 `lineTemplate:status` | 403 |
| T-11 | 租户隔离：跨租户查预算行项目 | 404 / 1102 |
| T-12 | 审计：每个写操作都有记录 | audit_logs 行数与业务操作数一致 |

---

## 九、迁移编号

| 编号 | 内容 |
| --- | --- |
| 017 | `budget_line_templates` 建表 + 权限种子（`lineTemplate:*`）+ down 脚本 |

---

## 十、变更记录

| 版本 | 日期 | 变更 |
| --- | --- | --- |
| v1.0 | 2026-12-22 | 初稿（树形结构，大类 + 明细） |
| v1.1 | 2026-12-22 | 去掉树形结构，改为平铺列表；去掉 parentId / level / path 字段 |
| v1.2 | 2026-12-23 | "收支类型"改为"预算类型"（revenue/cost/salary/expense/stat 5 选 1）；字段名 direction → budgetType；去除"主干"措辞，统一为"预算行项目" |
