<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import SysModal from '@/components/SysModal.vue';
import {
  createLineTemplate,
  listLineTemplates,
  updateLineTemplate,
  updateLineTemplateStatus,
} from '@/api/system/line-templates';
import type { BudgetLineTemplate, BudgetLineTemplateType, EntityStatus } from '@/types/system';
import { usePermissionStore } from '@/stores/permission';
import { validateLineTemplateCode, validateRequiredText } from '@/utils/form-validation';

const { t } = useI18n();
const permission = usePermissionStore();

const rows = ref<BudgetLineTemplate[]>([]);
const total = ref(0);
const loading = ref(false);
const loadError = ref(false);
const query = reactive({ keyword: '', status: 'all', budgetType: 'all' });

const canCreate = computed(() => permission.has('lineTemplate:create'));
const canUpdate = computed(() => permission.has('lineTemplate:update'));
const canStatus = computed(() => permission.has('lineTemplate:status'));

const visibleColCount = computed(() => {
  let n = 2; // updatedAt / actions 始终存在
  if (permission.canViewField('master.line-templates', 'code')) n += 1;
  if (permission.canViewField('master.line-templates', 'name')) n += 1;
  if (permission.canViewField('master.line-templates', 'budget_type')) n += 1;
  if (permission.canViewField('master.line-templates', 'subject_code')) n += 1;
  if (permission.canViewField('master.line-templates', 'status')) n += 1;
  return n;
});

const typeLabel: Record<BudgetLineTemplateType, string> = {
  revenue: t('master.lineTemplates.typeRevenue'),
  cost: t('master.lineTemplates.typeCost'),
  salary: t('master.lineTemplates.typeSalary'),
  expense: t('master.lineTemplates.typeExpense'),
  stat: t('master.lineTemplates.typeStat'),
};

function typeClass(type: BudgetLineTemplateType): string {
  const map: Record<BudgetLineTemplateType, string> = {
    revenue: 'sys-tag--info',
    cost: 'sys-tag--warning',
    salary: 'sys-tag--success',
    expense: 'sys-tag--danger',
    stat: 'sys-tag--default',
  };
  return map[type];
}

async function loadRows() {
  loading.value = true;
  loadError.value = false;
  try {
    const result = await listLineTemplates({
      keyword: query.keyword || undefined,
      status: query.status as 'all' | EntityStatus,
      budgetType: query.budgetType as 'all' | BudgetLineTemplateType,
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
  query.budgetType = 'all';
  loadRows();
}

/* ---------------- 新建 / 编辑 ---------------- */
const formVisible = ref(false);
const formMode = ref<'create' | 'edit'>('create');
const formSaving = ref(false);
const formError = ref('');
const editing = ref<BudgetLineTemplate | null>(null);
const form = reactive({
  code: '',
  name: '',
  budgetType: 'expense' as BudgetLineTemplateType,
  subjectCode: '',
  description: '',
  sortOrder: 0,
  enableSub: false,
});
const fieldErrors = reactive({ code: '', name: '' });

function resetFieldErrors() {
  fieldErrors.code = '';
  fieldErrors.name = '';
}

function validateField(field: 'code' | 'name'): boolean {
  if (field === 'code') {
    const code = form.code.trim();
    if (!code) {
      fieldErrors.code = t('system.common.required');
    } else if (!validateLineTemplateCode(code)) {
      fieldErrors.code = t('master.lineTemplates.codeInvalid');
    } else {
      fieldErrors.code = '';
    }
    return !fieldErrors.code;
  }

  const name = form.name.trim();
  if (!name) {
    fieldErrors.name = t('system.common.required');
  } else if (!validateRequiredText(name, 100)) {
    fieldErrors.name = t('system.common.tooLong', { max: 100 });
  } else {
    fieldErrors.name = '';
  }
  return !fieldErrors.name;
}

function revalidate(field: 'code' | 'name') {
  if (fieldErrors[field]) validateField(field);
}

function formatDateTime(value: string | null): string {
  if (!value) return '-';
  return new Date(value).toLocaleString();
}

function openCreate() {
  formMode.value = 'create';
  editing.value = null;
  form.code = '';
  form.name = '';
  form.budgetType = 'expense';
  form.subjectCode = '';
  form.description = '';
  form.sortOrder = 0;
  form.enableSub = false;
  formError.value = '';
  resetFieldErrors();
  formVisible.value = true;
}

function openEdit(row: BudgetLineTemplate) {
  formMode.value = 'edit';
  editing.value = row;
  form.code = row.code;
  form.name = row.name;
  form.budgetType = row.budgetType;
  form.subjectCode = row.subjectCode ?? '';
  form.description = row.description ?? '';
  form.sortOrder = row.sortOrder;
  form.enableSub = !!row.enableSub;
  formError.value = '';
  resetFieldErrors();
  formVisible.value = true;
}

async function submitForm() {
  formError.value = '';
  const codeValid = formMode.value === 'create' ? validateField('code') : true;
  const nameValid = validateField('name');
  if (!(codeValid && nameValid)) {
    formError.value = t('system.common.fixErrors');
    return;
  }

  // 只提交当前用户有字段编辑权限的字段，避免后端拦截
  const MENU = 'master.line-templates';
  const canEdit = (fieldCode: string) => permission.canEditField(MENU, fieldCode);

  formSaving.value = true;
  try {
    if (formMode.value === 'create') {
      const payload: Parameters<typeof createLineTemplate>[0] = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        budgetType: form.budgetType,
      };
      if (canEdit('subject_code')) payload.subjectCode = form.subjectCode.trim() || undefined;
      if (canEdit('description')) payload.description = form.description.trim() || undefined;
      if (canEdit('sort_order')) payload.sortOrder = form.sortOrder;
      if (canEdit('enable_sub')) payload.enableSub = form.enableSub;
      await createLineTemplate(payload);
      ElMessage.success(t('master.lineTemplates.createSuccess'));
    } else if (editing.value) {
      const payload: Parameters<typeof updateLineTemplate>[1] = {};
      if (canEdit('name')) payload.name = form.name.trim();
      if (canEdit('subject_code')) payload.subjectCode = form.subjectCode.trim() || null;
      if (canEdit('description')) payload.description = form.description.trim() || null;
      if (canEdit('sort_order')) payload.sortOrder = form.sortOrder;
      if (canEdit('enable_sub')) payload.enableSub = form.enableSub;
      await updateLineTemplate(editing.value.id, payload);
      ElMessage.success(t('master.lineTemplates.updateSuccess'));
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
const statusTarget = ref<BudgetLineTemplate | null>(null);
const nextStatus = ref<EntityStatus>('enabled');

function openStatus(row: BudgetLineTemplate, status: EntityStatus) {
  statusTarget.value = row;
  nextStatus.value = status;
  statusVisible.value = true;
}

async function submitStatus() {
  if (!statusTarget.value) return;
  statusSaving.value = true;
  try {
    await updateLineTemplateStatus(statusTarget.value.id, nextStatus.value);
    ElMessage.success(t('master.lineTemplates.statusSuccess'));
    statusVisible.value = false;
    await loadRows();
  } finally {
    statusSaving.value = false;
  }
}

onMounted(loadRows);
</script>

<template>
  <div class="sys-page">
    <div class="sys-card">
      <div class="sys-toolbar">
        <div class="sys-toolbar__left">
          <input
            v-model="query.keyword"
            class="sys-input sys-input--search"
            :placeholder="t('master.lineTemplates.keywordPlaceholder')"
            @keyup.enter="loadRows"
          />
          <select v-model="query.status" class="sys-select" @change="loadRows">
            <option value="all">{{ t('master.lineTemplates.allStatus') }}</option>
            <option value="enabled">{{ t('system.common.enabled') }}</option>
            <option value="disabled">{{ t('system.common.disabled') }}</option>
          </select>
          <select v-model="query.budgetType" class="sys-select" @change="loadRows">
            <option value="all">{{ t('master.lineTemplates.allType') }}</option>
            <option value="revenue">{{ typeLabel.revenue }}</option>
            <option value="cost">{{ typeLabel.cost }}</option>
            <option value="salary">{{ typeLabel.salary }}</option>
            <option value="expense">{{ typeLabel.expense }}</option>
            <option value="stat">{{ typeLabel.stat }}</option>
          </select>
          <button type="button" class="sys-btn sys-btn--primary" @click="loadRows">
            {{ t('system.common.search') }}
          </button>
          <button type="button" class="sys-btn" @click="resetQuery">
            {{ t('system.common.reset') }}
          </button>
        </div>
        <div class="sys-toolbar__right">
          <button v-if="canCreate" type="button" class="sys-btn sys-btn--primary" @click="openCreate">
            + {{ t('master.lineTemplates.createTitle') }}
          </button>
        </div>
      </div>

      <div v-if="loadError" class="sys-empty">
        {{ t('system.common.loadError') }}
        <button type="button" class="sys-btn" @click="loadRows">{{ t('system.common.retry') }}</button>
      </div>

      <div v-else class="sys-table-wrap">
        <table class="sys-table">
          <thead>
            <tr>
              <th v-if="permission.canViewField('master.line-templates', 'code')">{{ t('master.lineTemplates.code') }}</th>
              <th v-if="permission.canViewField('master.line-templates', 'name')">{{ t('master.lineTemplates.name') }}</th>
              <th v-if="permission.canViewField('master.line-templates', 'budget_type')">{{ t('master.lineTemplates.budgetType') }}</th>
              <th v-if="permission.canViewField('master.line-templates', 'subject_code')">{{ t('master.lineTemplates.subjectCode') }}</th>
              <th v-if="permission.canViewField('master.line-templates', 'status')">{{ t('system.common.status') }}</th>
              <th>{{ t('system.common.updatedAt') }}</th>
              <th class="col-actions">{{ t('system.common.actions') }}</th>
            </tr>
          </thead>
          <tbody v-if="loading">
            <tr>
              <td :colspan="visibleColCount" class="sys-empty">{{ t('system.common.loading') }}</td>
            </tr>
          </tbody>
          <tbody v-else-if="rows.length === 0">
            <tr>
              <td :colspan="visibleColCount" class="sys-empty">{{ t('system.common.empty') }}</td>
            </tr>
          </tbody>
          <tbody v-else>
            <tr v-for="row in rows" :key="row.id">
              <td v-if="permission.canViewField('master.line-templates', 'code')" class="cell-code">{{ row.code ?? '-' }}</td>
              <td v-if="permission.canViewField('master.line-templates', 'name')">{{ row.name ?? '-' }}</td>
              <td v-if="permission.canViewField('master.line-templates', 'budget_type')">
                <span v-if="row.budgetType" class="sys-tag" :class="typeClass(row.budgetType)">{{ typeLabel[row.budgetType] }}</span>
                <span v-else>-</span>
              </td>
              <td v-if="permission.canViewField('master.line-templates', 'subject_code')" class="is-muted">{{ row.subjectCode ?? '-' }}</td>
              <td v-if="permission.canViewField('master.line-templates', 'status')">
                <span
                  class="sys-tag"
                  :class="row.status === 'enabled' ? 'sys-tag--success' : 'sys-tag--info'"
                >
                  {{ row.status === 'enabled' ? t('system.common.enabled') : row.status === 'disabled' ? t('system.common.disabled') : '-' }}
                </span>
              </td>
              <td class="is-muted">{{ formatDateTime(row.updatedAt) }}</td>
              <td class="col-actions">
                <button v-if="canUpdate" type="button" class="sys-btn sys-btn--text" @click="openEdit(row)">
                  {{ t('system.common.edit') }}
                </button>
                <button
                  v-if="canStatus"
                  type="button"
                  class="sys-btn sys-btn--text"
                  @click="openStatus(row, row.status === 'enabled' ? 'disabled' : 'enabled')"
                >
                  {{ row.status === 'enabled' ? t('system.common.disable') : t('system.common.enable') }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 新建 / 编辑弹窗 -->
    <SysModal
      v-if="formVisible"
      :title="formMode === 'create' ? t('master.lineTemplates.createTitle') : t('master.lineTemplates.editTitle')"
      :confirm-loading="formSaving"
      @close="formVisible = false"
      @confirm="submitForm"
    >
      <div v-if="permission.canViewField('master.line-templates', 'code')" class="sys-form-row">
        <label>{{ t('master.lineTemplates.code') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.code"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.code }"
          :disabled="formMode === 'edit' || !permission.canEditField('master.line-templates', 'code')"
          :placeholder="t('master.lineTemplates.codePlaceholder')"
          @blur="validateField('code')"
          @input="revalidate('code')"
        />
        <span class="sys-form-rule" :class="{ 'sys-form-rule--error': fieldErrors.code }">
          {{ fieldErrors.code || t('master.lineTemplates.codePlaceholder') }}
        </span>
      </div>
      <div v-if="permission.canViewField('master.line-templates', 'name')" class="sys-form-row">
        <label>{{ t('master.lineTemplates.name') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.name"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.name }"
          :disabled="!permission.canEditField('master.line-templates', 'name')"
          :placeholder="t('master.lineTemplates.namePlaceholder')"
          @blur="validateField('name')"
          @input="revalidate('name')"
        />
        <span class="sys-form-rule" :class="{ 'sys-form-rule--error': fieldErrors.name }">
          {{ fieldErrors.name || t('system.common.nameHint', { max: 100 }) }}
        </span>
      </div>
      <div v-if="permission.canViewField('master.line-templates', 'budget_type')" class="sys-form-row">
        <label>{{ t('master.lineTemplates.budgetType') }}<span class="sys-form-required">*</span></label>
        <div class="type-radio-group">
          <button
            v-for="opt in (['revenue','cost','salary','expense','stat'] as const)"
            :key="opt"
            type="button"
            class="type-radio"
            :class="{ active: form.budgetType === opt }"
            :disabled="formMode === 'edit' || !permission.canEditField('master.line-templates', 'budget_type')"
            @click="form.budgetType = opt"
          >
            {{ typeLabel[opt] }}
          </button>
        </div>
      </div>
      <div v-if="permission.canViewField('master.line-templates', 'enable_sub')" class="sys-form-row">
        <label>{{ t('master.lineTemplates.enableSub') }}</label>
        <div class="enable-sub-row">
          <button
            type="button"
            class="enable-sub-toggle"
            :class="{ active: form.enableSub }"
            role="switch"
            :aria-checked="form.enableSub"
            :disabled="!permission.canEditField('master.line-templates', 'enable_sub')"
            @click="form.enableSub = !form.enableSub"
          >
            <span class="enable-sub-knob"></span>
          </button>
          <span class="enable-sub-label">
            {{ form.enableSub ? t('system.common.enabled') : t('system.common.disabled') }}
          </span>
        </div>
        <span class="sys-form-rule">
          {{ t('master.lineTemplates.enableSubTip') }}
        </span>
      </div>
      <div v-if="permission.canViewField('master.line-templates', 'subject_code')" class="sys-form-row">
        <label>{{ t('master.lineTemplates.subjectCode') }}</label>
        <input
          v-model="form.subjectCode"
          class="sys-input"
          :disabled="!permission.canEditField('master.line-templates', 'subject_code')"
          :placeholder="t('master.lineTemplates.subjectCodePlaceholder')"
        />
      </div>
      <div v-if="permission.canViewField('master.line-templates', 'sort_order')" class="sys-form-row">
        <label>{{ t('master.lineTemplates.sortOrder') }}</label>
        <input
          v-model.number="form.sortOrder"
          type="number"
          class="sys-input"
          :disabled="!permission.canEditField('master.line-templates', 'sort_order')"
        />
      </div>
      <div v-if="permission.canViewField('master.line-templates', 'description')" class="sys-form-row">
        <label>{{ t('master.lineTemplates.description') }}</label>
        <textarea
          v-model="form.description"
          class="sys-input"
          :disabled="!permission.canEditField('master.line-templates', 'description')"
          :placeholder="t('master.lineTemplates.descriptionPlaceholder')"
        />
      </div>
      <p v-if="formError" class="sys-form-error">{{ formError }}</p>
    </SysModal>

    <!-- 启停确认弹窗 -->
    <SysModal
      v-if="statusVisible"
      :title="t('master.lineTemplates.statusTitle')"
      :confirm-loading="statusSaving"
      @close="statusVisible = false"
      @confirm="submitStatus"
    >
      <p>{{ t('master.lineTemplates.statusConfirm', { name: statusTarget?.name ?? '', status: nextStatus === 'disabled' ? t('system.common.disabled') : t('system.common.enabled') }) }}</p>
    </SysModal>
  </div>
</template>

<style scoped>
.type-radio-group {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 8px;
}
.type-radio {
  height: 34px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  background: #fff;
  cursor: pointer;
  font-size: 13px;
  color: #606266;
  transition: all 0.15s;
}
.type-radio:hover:not(:disabled) {
  border-color: #1f3a5f;
  color: #1f3a5f;
}
.type-radio.active {
  border-color: #1f3a5f;
  background: #1f3a5f;
  color: #fff;
  font-weight: 500;
}
.type-radio:disabled {
  cursor: not-allowed;
  opacity: 0.5;
  background: #f5f7fa;
  color: #909399;
  border-color: #e4e7ed;
}
.type-radio.active:disabled {
  background: #c0c4cc;
  border-color: #c0c4cc;
  color: #fff;
  opacity: 0.7;
}
.cell-code {
  font-family: 'SF Mono', Menlo, Consolas, monospace;
  color: #1f3a5f;
  font-weight: 500;
}
.enable-sub-row {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 34px; /* 与其他输入框行高对齐 */
}
.enable-sub-toggle {
  position: relative;
  width: 40px;
  height: 22px;
  border-radius: 11px;
  border: 1px solid #dcdfe6;
  background: #dcdfe6;
  cursor: pointer;
  transition: all 0.2s;
  padding: 0;
}
.enable-sub-toggle.active {
  background: #1f3a5f;
  border-color: #1f3a5f;
}
.enable-sub-knob {
  position: absolute;
  top: 1px;
  left: 1px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.2s;
}
.enable-sub-toggle.active .enable-sub-knob {
  transform: translateX(18px);
}
.enable-sub-toggle:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
.enable-sub-label {
  font-size: 13px;
  color: #606266;
}
.enable-sub-toggle:disabled + .enable-sub-label {
  color: #909399;
}
</style>
