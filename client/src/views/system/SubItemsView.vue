<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import SysModal from '@/components/SysModal.vue';
import { listLineTemplates } from '@/api/system/line-templates';
import { listDimensions } from '@/api/system/dimensions';
import {
  createSubItem,
  deleteSubItem,
  listSubItems,
  updateSubItem,
  updateSubItemStatus,
} from '@/api/system/sub-items';
import type {
  BudgetDimension,
  BudgetLineTemplate,
  BudgetSubItem,
  EntityStatus,
  SubItemFillMode,
  SubItemUnit,
} from '@/types/system';
import { usePermissionStore } from '@/stores/permission';

const { t } = useI18n();
const permission = usePermissionStore();

const canCreate = computed(() => permission.has('subItem:create'));
const canUpdate = computed(() => permission.has('subItem:update'));
const canStatus = computed(() => permission.has('subItem:status'));
const canDelete = computed(() => permission.has('subItem:delete'));

const visibleColCount = computed(() => {
  let n = 1; // actions
  if (permission.canViewField('master.sub-items', 'code')) n += 1;
  if (permission.canViewField('master.sub-items', 'name')) n += 1;
  if (permission.canViewField('master.sub-items', 'fill_mode')) n += 1;
  if (permission.canViewField('master.sub-items', 'dims')) n += 1;
  if (permission.canViewField('master.sub-items', 'standard_id')) n += 1;
  if (permission.canViewField('master.sub-items', 'status')) n += 1;
  return n;
});

/* ---------------- 左侧：行项目树 ---------------- */
const lineTemplates = ref<BudgetLineTemplate[]>([]);
const activeLineId = ref<number | null>(null);
const treeKeyword = ref('');
const treeLoading = ref(false);

const filteredLines = computed(() => {
  const kw = treeKeyword.value.trim().toLowerCase();
  // 仅显示「启用 + 已开启明细子项开关」的行项目（SPEC-011 §6.2 + SPEC-012）
  return lineTemplates.value.filter(
    (l) => l.status === 'enabled' && l.enableSub && (!kw || l.name.toLowerCase().includes(kw) || l.code.toLowerCase().includes(kw)),
  );
});

async function loadLines() {
  treeLoading.value = true;
  try {
    const result = await listLineTemplates({ pageSize: 100, status: 'enabled' });
    lineTemplates.value = result.items;
    if (!activeLineId.value && result.items.length > 0) {
      activeLineId.value = result.items[0].id;
    }
  } finally {
    treeLoading.value = false;
  }
}

const activeLine = computed(() => lineTemplates.value.find((l) => l.id === activeLineId.value) ?? null);

function selectLine(id: number) {
  activeLineId.value = id;
  query.keyword = '';
  loadRows();
}

/* ---------------- 右侧：子项表 ---------------- */
const rows = ref<BudgetSubItem[]>([]);
const total = ref(0);
const loading = ref(false);
const loadError = ref(false);
const query = reactive({ keyword: '', status: 'all' as 'all' | EntityStatus });

async function loadRows() {
  if (!activeLineId.value) {
    rows.value = [];
    total.value = 0;
    return;
  }
  loading.value = true;
  loadError.value = false;
  try {
    const result = await listSubItems({
      lineTemplateId: activeLineId.value,
      keyword: query.keyword || undefined,
      status: query.status,
      pageSize: 100,
    });
    rows.value = result.items;
    total.value = result.total;
  } catch {
    loadError.value = true;
    rows.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

function resetQuery() {
  query.keyword = '';
  query.status = 'all';
  loadRows();
}

/* ---------------- 单位 / 填报方式 / 维度 / 标准 ---------------- */
const UNITS: SubItemUnit[] = ['元/晚', '元/次', '元/天', '元/人·月', '元/月', '元/年'];

const FILL_MODES: SubItemFillMode[] = ['standard', 'manual', 'pending'];

function fillModeLabel(mode: SubItemFillMode): string {
  return t(`master.subItems.fillMode.${mode}`);
}

// 维度库由「预算维度维护」页面独立维护（SPEC-012），此处仅按编码引用
const dimLib = ref<BudgetDimension[]>([]);

async function loadDimLib() {
  try {
    const result = await listDimensions();
    dimLib.value = result.items;
  } catch {
    dimLib.value = [];
  }
}

const STANDARD_LIB = [
  { id: 1, code: 'ST-HOTEL', nameKey: 'master.subItems.std.hotel', dims: ['REGION', 'RANK'] },
  { id: 2, code: 'ST-TRAFFIC', nameKey: 'master.subItems.std.traffic', dims: ['RANK'] },
  { id: 3, code: 'ST-MEAL', nameKey: 'master.subItems.std.meal', dims: ['RANK'] },
  { id: 4, code: 'ST-OFFICE', nameKey: 'master.subItems.std.office', dims: ['DEPT'] },
  { id: 5, code: 'ST-PHONE', nameKey: 'master.subItems.std.phone', dims: ['POST'] },
  { id: 6, code: 'ST-WF', nameKey: 'master.subItems.std.wf', dims: ['DEPT', 'RANK'] },
];

function dimLabel(code: string): string {
  const item = dimLib.value.find((d) => d.code === code);
  return item ? item.name : code;
}

function standardLabel(id: number | null): string {
  if (!id) return '-';
  const std = STANDARD_LIB.find((s) => s.id === id);
  return std ? t(std.nameKey) : `#${id}`;
}

/* ---------------- 新建 / 编辑 ---------------- */
const formVisible = ref(false);
const formMode = ref<'create' | 'edit'>('create');
const formSaving = ref(false);
const formError = ref('');
const editing = ref<BudgetSubItem | null>(null);

const form = reactive({
  code: '',
  name: '',
  unit: '元/次' as SubItemUnit,
  fillMode: 'pending' as SubItemFillMode,
  dims: [] as string[],
  standardId: null as number | null,
  required: false,
  inTotal: true,
  sortOrder: 0,
  description: '',
});
const fieldErrors = reactive({ code: '', name: '' });

function resetFieldErrors() {
  fieldErrors.code = '';
  fieldErrors.name = '';
}

function toggleDim(code: string) {
  const idx = form.dims.indexOf(code);
  if (idx >= 0) form.dims.splice(idx, 1);
  else form.dims.push(code);
}

function openCreate() {
  if (!activeLineId.value) {
    ElMessage.warning(t('master.subItems.selectLineFirst'));
    return;
  }
  formMode.value = 'create';
  editing.value = null;
  form.code = '';
  form.name = '';
  form.unit = '元/次';
  form.fillMode = 'pending';
  form.dims = [];
  form.standardId = null;
  form.required = false;
  form.inTotal = true;
  form.sortOrder = 0;
  form.description = '';
  formError.value = '';
  resetFieldErrors();
  formVisible.value = true;
}

function openEdit(row: BudgetSubItem) {
  formMode.value = 'edit';
  editing.value = row;
  form.code = row.code;
  form.name = row.name;
  form.unit = row.unit;
  form.fillMode = row.fillMode;
  form.dims = [...row.dims];
  form.standardId = row.standardId;
  form.required = row.required;
  form.inTotal = row.inTotal;
  form.sortOrder = row.sortOrder;
  form.description = row.description ?? '';
  formError.value = '';
  resetFieldErrors();
  formVisible.value = true;
}

async function submitForm() {
  formError.value = '';
  fieldErrors.code = '';
  fieldErrors.name = '';

  if (formMode.value === 'create' && !form.code.trim()) {
    fieldErrors.code = t('system.common.required');
  }
  if (!form.name.trim()) {
    fieldErrors.name = t('system.common.required');
  }
  if (form.fillMode === 'standard' && !form.standardId) {
    formError.value = t('master.subItems.standardRequired');
    return;
  }
  if (fieldErrors.code || fieldErrors.name) {
    formError.value = t('system.common.fixErrors');
    return;
  }

  formSaving.value = true;
  try {
    const MENU = 'master.sub-items';
    const canEdit = (f: string) => permission.canEditField(MENU, f);
    const payloadDims = form.dims.length > 0 ? [...form.dims] : [];
    if (formMode.value === 'create') {
      const payload: Parameters<typeof createSubItem>[0] = {
        lineTemplateId: activeLineId.value!,
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        unit: form.unit,
        fillMode: form.fillMode,
      };
      if (canEdit('dims')) payload.dims = payloadDims;
      if (canEdit('standard_id')) payload.standardId = form.fillMode === 'standard' ? form.standardId : null;
      if (canEdit('required')) payload.required = form.required;
      if (canEdit('in_total')) payload.inTotal = form.inTotal;
      if (canEdit('sort_order')) payload.sortOrder = form.sortOrder;
      if (canEdit('description')) payload.description = form.description.trim() || undefined;
      await createSubItem(payload);
      ElMessage.success(t('master.subItems.createSuccess'));
    } else if (editing.value) {
      const payload: Parameters<typeof updateSubItem>[1] = {};
      if (canEdit('name')) payload.name = form.name.trim();
      if (canEdit('unit')) payload.unit = form.unit;
      if (canEdit('fill_mode')) payload.fillMode = form.fillMode;
      if (canEdit('dims')) payload.dims = payloadDims;
      if (canEdit('standard_id')) payload.standardId = form.fillMode === 'standard' ? form.standardId : null;
      if (canEdit('required')) payload.required = form.required;
      if (canEdit('in_total')) payload.inTotal = form.inTotal;
      if (canEdit('sort_order')) payload.sortOrder = form.sortOrder;
      if (canEdit('description')) payload.description = form.description.trim() || null;
      await updateSubItem(editing.value.id, payload);
      ElMessage.success(t('master.subItems.updateSuccess'));
    }
    formVisible.value = false;
    await loadRows();
  } catch {
    // 错误提示由 http 拦截器统一处理
  } finally {
    formSaving.value = false;
  }
}

/* ---------------- 启停 ---------------- */
const statusVisible = ref(false);
const statusSaving = ref(false);
const statusTarget = ref<BudgetSubItem | null>(null);
const nextStatus = ref<EntityStatus>('enabled');

function openStatus(row: BudgetSubItem) {
  if (row.referenced) {
    ElMessage.warning(t('master.subItems.referencedLocked'));
    return;
  }
  statusTarget.value = row;
  nextStatus.value = row.status === 'enabled' ? 'disabled' : 'enabled';
  statusVisible.value = true;
}

async function submitStatus() {
  if (!statusTarget.value) return;
  statusSaving.value = true;
  try {
    await updateSubItemStatus(statusTarget.value.id, nextStatus.value);
    ElMessage.success(t('master.subItems.statusSuccess'));
    statusVisible.value = false;
    await loadRows();
  } finally {
    statusSaving.value = false;
  }
}

/* ---------------- 删除 ---------------- */
const deleteVisible = ref(false);
const deleteSaving = ref(false);
const deleteTarget = ref<BudgetSubItem | null>(null);

function openDelete(row: BudgetSubItem) {
  if (row.referenced) {
    ElMessage.warning(t('master.subItems.referencedLocked'));
    return;
  }
  deleteTarget.value = row;
  deleteVisible.value = true;
}

async function submitDelete() {
  if (!deleteTarget.value) return;
  deleteSaving.value = true;
  try {
    await deleteSubItem(deleteTarget.value.id);
    ElMessage.success(t('master.subItems.deleteSuccess'));
    deleteVisible.value = false;
    await loadRows();
  } finally {
    deleteSaving.value = false;
  }
}

onMounted(async () => {
  await Promise.all([loadLines(), loadDimLib()]);
  await loadRows();
});
</script>

<template>
  <div class="sys-page sub-items-page">
    <!-- 左侧：行项目树 -->
    <aside class="sys-card side">
      <div class="side-head">
        <span class="bar"></span>
        {{ t('master.subItems.lineTreeTitle') }}
      </div>
      <div class="side-search">
        <input
          v-model="treeKeyword"
          class="sys-input sys-input--search"
          :placeholder="t('master.subItems.lineSearchPlaceholder')"
          style="width: 100%"
        />
      </div>
      <div class="side-meta">
        {{ t('master.subItems.lineCount', { n: filteredLines.length }) }}
      </div>
      <div class="tree">
        <div v-if="treeLoading" class="sys-empty">{{ t('system.common.loading') }}</div>
        <template v-else>
          <div
            v-for="line in filteredLines"
            :key="line.id"
            class="tree-node"
            :class="{ active: line.id === activeLineId }"
            @click="selectLine(line.id)"
          >
            <span class="nm">{{ line.name }}</span>
            <span class="code">{{ line.code }}</span>
          </div>
          <div v-if="filteredLines.length === 0" class="sys-empty">{{ t('system.common.empty') }}</div>
        </template>
      </div>
    </aside>

    <!-- 右侧：子项表 -->
    <section class="sys-card main">
      <div class="main-head">
        <div class="main-title">
          <span>{{ activeLine?.name ?? '-' }}</span>
          <span class="sub">{{ t('master.subItems.subCount', { n: total }) }}</span>
        </div>
      </div>

      <div class="sys-toolbar">
        <div class="sys-toolbar__left">
          <input
            v-model="query.keyword"
            class="sys-input sys-input--search"
            :placeholder="t('master.subItems.keywordPlaceholder')"
            @keyup.enter="loadRows"
          />
          <select v-model="query.status" class="sys-select" @change="loadRows">
            <option value="all">{{ t('master.lineTemplates.allStatus') }}</option>
            <option value="enabled">{{ t('system.common.enabled') }}</option>
            <option value="disabled">{{ t('system.common.disabled') }}</option>
          </select>
          <button type="button" class="sys-btn sys-btn--primary" @click="loadRows">
            {{ t('system.common.search') }}
          </button>
          <button type="button" class="sys-btn" @click="resetQuery">
            {{ t('system.common.reset') }}
          </button>
        </div>
        <div class="sys-toolbar__right">
          <button
            v-if="canCreate"
            type="button"
            class="sys-btn sys-btn--primary"
            :disabled="!activeLineId"
            @click="openCreate"
          >
            + {{ t('master.subItems.createTitle') }}
          </button>
        </div>
      </div>

      <div class="hint-line">{{ t('master.subItems.hint') }}</div>

      <div v-if="loadError" class="sys-empty">
        {{ t('system.common.loadError') }}
        <button type="button" class="sys-btn" @click="loadRows">{{ t('system.common.retry') }}</button>
      </div>

      <div v-else class="sys-table-wrap">
        <table class="sys-table">
          <thead>
            <tr>
              <th v-if="permission.canViewField('master.sub-items', 'code')" style="width: 100px">{{ t('master.subItems.code') }}</th>
              <th v-if="permission.canViewField('master.sub-items', 'name')" style="width: 200px">{{ t('master.subItems.name') }}</th>
              <th v-if="permission.canViewField('master.sub-items', 'fill_mode')" style="width: 100px">{{ t('master.subItems.fillModeLabel') }}</th>
              <th v-if="permission.canViewField('master.sub-items', 'dims')">{{ t('master.subItems.dims') }}</th>
              <th v-if="permission.canViewField('master.sub-items', 'standard_id')" style="width: 130px">{{ t('master.subItems.standard') }}</th>
              <th v-if="permission.canViewField('master.sub-items', 'status')" style="width: 80px">{{ t('system.common.status') }}</th>
              <th class="col-actions" style="width: 140px">{{ t('system.common.actions') }}</th>
            </tr>
          </thead>
          <tbody v-if="loading">
            <tr><td :colspan="visibleColCount" class="sys-empty">{{ t('system.common.loading') }}</td></tr>
          </tbody>
          <tbody v-else-if="rows.length === 0">
            <tr><td :colspan="visibleColCount" class="sys-empty">{{ t('system.common.empty') }}</td></tr>
          </tbody>
          <tbody v-else>
            <tr v-for="row in rows" :key="row.id" :class="{ 'row-off': row.status === 'disabled' }">
              <td v-if="permission.canViewField('master.sub-items', 'code')" class="cell-code">{{ row.code ?? '-' }}</td>
              <td v-if="permission.canViewField('master.sub-items', 'name')" class="nm-cell">
                <span class="nm">{{ row.name ?? '-' }}</span>
                <span v-if="row.required" class="req">*</span>
                <span class="unit">{{ row.unit }}</span>
              </td>
              <td v-if="permission.canViewField('master.sub-items', 'fill_mode')">{{ row.fillMode ? fillModeLabel(row.fillMode) : '-' }}</td>
              <td v-if="permission.canViewField('master.sub-items', 'dims')">
                <span v-if="!row.dims || row.dims.length === 0" class="is-muted">—</span>
                <span v-for="d in row.dims" :key="d" class="sys-tag">{{ dimLabel(d) }}</span>
              </td>
              <td v-if="permission.canViewField('master.sub-items', 'standard_id')" :class="{ 'is-muted': row.fillMode !== 'standard' || !row.standardId }">
                {{ row.fillMode === 'standard' ? standardLabel(row.standardId) : '—' }}
              </td>
              <td v-if="permission.canViewField('master.sub-items', 'status')">
                <span
                  class="sys-tag"
                  :class="row.status === 'enabled' ? 'sys-tag--success' : 'sys-tag--info'"
                  :style="canStatus && !row.referenced ? 'cursor: pointer' : ''"
                  :title="row.referenced ? t('master.subItems.referencedTip') : ''"
                  @click="canStatus && openStatus(row)"
                >
                  {{ row.status === 'enabled' ? t('system.common.enabled') : row.status === 'disabled' ? t('system.common.disabled') : '-' }}
                </span>
              </td>
              <td class="col-actions">
                <button
                  v-if="canUpdate"
                  type="button"
                  class="sys-btn sys-btn--text"
                  @click="openEdit(row)"
                >
                  {{ t('system.common.edit') }}
                </button>
                <button
                  v-if="canDelete && !row.referenced"
                  type="button"
                  class="sys-btn sys-btn--text sys-btn--text-danger"
                  @click="openDelete(row)"
                >
                  {{ t('system.common.delete') }}
                </button>
                <span v-else-if="row.referenced" class="is-muted" style="font-size: 12px; margin-left: 8px">
                  {{ t('master.subItems.referencedBadge') }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 新增 / 编辑弹窗 -->
    <SysModal
      v-if="formVisible"
      :title="formMode === 'create' ? t('master.subItems.createTitle') : t('master.subItems.editTitle')"
      :confirm-loading="formSaving"
      @close="formVisible = false"
      @confirm="submitForm"
    >
      <div class="sys-form-row">
        <label>{{ t('master.subItems.lineTemplate') }}</label>
        <input class="sys-input" :value="activeLine?.name ?? ''" disabled />
      </div>
      <div v-if="permission.canViewField('master.sub-items', 'code')" class="sys-form-row">
        <label>{{ t('master.subItems.code') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.code"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.code }"
          :disabled="formMode === 'edit' || !permission.canEditField('master.sub-items', 'code')"
          :placeholder="t('master.subItems.codePlaceholder')"
        />
        <span class="sys-form-rule" :class="{ 'sys-form-rule--error': fieldErrors.code }">
          {{ fieldErrors.code || t('master.subItems.codeHint') }}
        </span>
      </div>
      <div v-if="permission.canViewField('master.sub-items', 'name')" class="sys-form-row">
        <label>{{ t('master.subItems.name') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.name"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.name }"
          :disabled="!permission.canEditField('master.sub-items', 'name')"
          :placeholder="t('master.subItems.namePlaceholder')"
        />
        <span class="sys-form-rule" :class="{ 'sys-form-rule--error': fieldErrors.name }">
          {{ fieldErrors.name || t('system.common.nameHint', { max: 100 }) }}
        </span>
      </div>
      <div v-if="permission.canViewField('master.sub-items', 'unit')" class="sys-form-row">
        <label>{{ t('master.subItems.unit') }}</label>
        <select
          v-model="form.unit"
          class="sys-select"
          :disabled="!permission.canEditField('master.sub-items', 'unit')"
        >
          <option v-for="u in UNITS" :key="u" :value="u">{{ u }}</option>
        </select>
      </div>
      <div v-if="permission.canViewField('master.sub-items', 'dims')" class="sys-form-row">
        <label>{{ t('master.subItems.dims') }}<span class="hint-inline">{{ t('master.subItems.dimsHint') }}</span></label>
        <div class="dim-options">
          <label v-for="d in dimLib" :key="d.code" :class="{ checked: form.dims.includes(d.code) }">
            <input
              type="checkbox"
              :checked="form.dims.includes(d.code)"
              :disabled="!permission.canEditField('master.sub-items', 'dims')"
              @change="toggleDim(d.code)"
            />
            {{ d.name }}
          </label>
        </div>
      </div>
      <div v-if="permission.canViewField('master.sub-items', 'fill_mode')" class="sys-form-row">
        <label>{{ t('master.subItems.fillModeLabel') }}</label>
        <select
          v-model="form.fillMode"
          class="sys-select"
          :disabled="!permission.canEditField('master.sub-items', 'fill_mode')"
          @change="form.standardId = null"
        >
          <option v-for="m in FILL_MODES" :key="m" :value="m">{{ fillModeLabel(m) }}</option>
        </select>
      </div>
      <div v-if="form.fillMode === 'standard' && permission.canViewField('master.sub-items', 'standard_id')" class="sys-form-row">
        <label>{{ t('master.subItems.standard') }}<span class="sys-form-required">*</span></label>
        <select
          v-model.number="form.standardId"
          class="sys-select"
          :disabled="!permission.canEditField('master.sub-items', 'standard_id')"
        >
          <option :value="null" disabled>{{ t('master.subItems.standardPlaceholder') }}</option>
          <option v-for="s in STANDARD_LIB" :key="s.id" :value="s.id">
            {{ t(s.nameKey) }}（{{ s.dims.map(dimLabel).join('×') }}）
          </option>
        </select>
      </div>
      <div class="sys-form-row">
        <div class="check-row">
          <label v-if="permission.canViewField('master.sub-items', 'required')">
            <input
              v-model="form.required"
              type="checkbox"
              :disabled="!permission.canEditField('master.sub-items', 'required')"
            />
            {{ t('master.subItems.required') }}
          </label>
          <label v-if="permission.canViewField('master.sub-items', 'in_total')">
            <input
              v-model="form.inTotal"
              type="checkbox"
              :disabled="!permission.canEditField('master.sub-items', 'in_total')"
            />
            {{ t('master.subItems.inTotal') }}
          </label>
        </div>
      </div>
      <p v-if="formError" class="sys-form-error">{{ formError }}</p>
    </SysModal>

    <!-- 启停确认 -->
    <SysModal
      v-if="statusVisible"
      :title="t('master.subItems.statusTitle')"
      :confirm-loading="statusSaving"
      @close="statusVisible = false"
      @confirm="submitStatus"
    >
      <p>
        {{ t('master.subItems.statusConfirm', {
          name: statusTarget?.name ?? '',
          status: nextStatus === 'disabled' ? t('system.common.disabled') : t('system.common.enabled'),
        }) }}
      </p>
    </SysModal>

    <!-- 删除确认 -->
    <SysModal
      v-if="deleteVisible"
      :title="t('master.subItems.deleteTitle')"
      :confirm-loading="deleteSaving"
      @close="deleteVisible = false"
      @confirm="submitDelete"
    >
      <p>{{ t('master.subItems.deleteConfirm', { name: deleteTarget?.name ?? '', code: deleteTarget?.code ?? '' }) }}</p>
    </SysModal>
  </div>
</template>

<style scoped>
.sub-items-page {
  display: flex;
  flex-direction: row;
  gap: 12px;
  height: 100%;
}

.side {
  width: 240px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.side-head {
  height: 50px; /* 与 .main-head 高度一致，左右两栏标题栏水平对齐 */
  display: flex;
  align-items: center;
  padding: 0 14px;
  border-bottom: 1px solid var(--border-light, #f2f6fc);
  font-size: 14px;
  font-weight: 600;
  color: #1f3a5f;
  gap: 8px;
}
.side-head .bar {
  width: 3px;
  height: 14px;
  background: #1f3a5f;
  border-radius: 2px;
}
.side-search { padding: 12px 12px 6px; }
.side-meta {
  padding: 0 14px 8px;
  font-size: 12px;
  color: #909399;
}
.tree {
  flex: 1;
  overflow-y: auto;
  padding: 4px 8px 12px;
}
.tree-node {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 6px;
  cursor: pointer;
  color: #606266;
  font-size: 13px;
  transition: background 0.15s;
}
.tree-node:hover { background: #f2f6fc; }
.tree-node.active {
  background: rgba(31, 58, 95, 0.08);
  color: #1f3a5f;
  font-weight: 600;
}
.tree-node .nm {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tree-node .code {
  font-size: 11px;
  color: #909399;
  font-family: Consolas, Menlo, monospace;
}

.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.main-head {
  min-height: 50px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  border-bottom: 1px solid #f2f6fc;
}
.main-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 15px;
  font-weight: 600;
  color: #1f3a5f;
}
.main-title .sub {
  font-size: 12px;
  font-weight: 400;
  color: #909399;
}

.hint-line {
  padding: 0 16px 10px;
  font-size: 12px;
  color: #909399;
}

.cell-code {
  font-family: 'SF Mono', Menlo, Consolas, monospace;
  color: #1f3a5f;
  font-weight: 500;
}

.nm-cell .nm { color: #303133; font-weight: 500; }
.nm-cell .req { color: #f56c6c; margin-left: 2px; }
.nm-cell .unit { color: #909399; font-size: 12px; margin-left: 6px; }

.row-off td { color: #c0c4cc; }

.dim-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.dim-options label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid #dcdfe6;
  border-radius: 14px;
  padding: 5px 13px;
  font-size: 12.5px;
  color: #606266;
  cursor: pointer;
  background: #fff;
  transition: all 0.15s;
}
.dim-options label.checked {
  border-color: #1f3a5f;
  background: rgba(31, 58, 95, 0.06);
  color: #1f3a5f;
}
.dim-options input[type='checkbox'] {
  width: 13px;
  height: 13px;
  accent-color: #1f3a5f;
  cursor: pointer;
}

.check-row { display: flex; gap: 20px; }
.check-row label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #606266;
  cursor: pointer;
}
.check-row input[type='checkbox'] {
  width: 14px;
  height: 14px;
  accent-color: #1f3a5f;
  cursor: pointer;
}

.hint-inline {
  margin-left: 6px;
  font-size: 12px;
  color: #909399;
  font-weight: 400;
}

.sys-btn--text-danger { color: #f56c6c; }
</style>
