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

function openCreate() {
  formMode.value = 'create';
  editing.value = null;
  form.code = '';
  form.name = '';
  form.budgetType = 'expense';
  form.subjectCode = '';
  form.description = '';
  form.sortOrder = 0;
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

  formSaving.value = true;
  try {
    if (formMode.value === 'create') {
      await createLineTemplate({
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        budgetType: form.budgetType,
        subjectCode: form.subjectCode.trim() || undefined,
        description: form.description.trim() || undefined,
        sortOrder: form.sortOrder,
      });
      ElMessage.success(t('master.lineTemplates.createSuccess'));
    } else if (editing.value) {
      await updateLineTemplate(editing.value.id, {
        name: form.name.trim(),
        subjectCode: form.subjectCode.trim() || null,
        description: form.description.trim() || null,
        sortOrder: form.sortOrder,
      });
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
            class="sys-input"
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
          <button type="button" class="sys-btn" @click="resetQuery">
            {{ t('system.common.reset') }}
          </button>
          <button type="button" class="sys-btn sys-btn--primary" @click="loadRows">
            {{ t('system.common.search') }}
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
              <th>{{ t('master.lineTemplates.code') }}</th>
              <th>{{ t('master.lineTemplates.name') }}</th>
              <th>{{ t('master.lineTemplates.budgetType') }}</th>
              <th>{{ t('master.lineTemplates.subjectCode') }}</th>
              <th>{{ t('system.common.status') }}</th>
              <th>{{ t('system.common.updatedAt') }}</th>
              <th>{{ t('system.common.actions') }}</th>
            </tr>
          </thead>
          <tbody v-if="loading">
            <tr>
              <td colspan="7" class="sys-empty">{{ t('system.common.loading') }}</td>
            </tr>
          </tbody>
          <tbody v-else-if="rows.length === 0">
            <tr>
              <td colspan="7" class="sys-empty">{{ t('system.common.empty') }}</td>
            </tr>
          </tbody>
          <tbody v-else>
            <tr v-for="row in rows" :key="row.id">
              <td class="cell-code">{{ row.code }}</td>
              <td>{{ row.name }}</td>
              <td>
                <span class="sys-tag" :class="typeClass(row.budgetType)">{{ typeLabel[row.budgetType] }}</span>
              </td>
              <td>{{ row.subjectCode ?? '—' }}</td>
              <td>
                <span
                  class="sys-tag"
                  :class="row.status === 'enabled' ? 'sys-tag--success' : 'sys-tag--default'"
                >
                  {{ row.status === 'enabled' ? t('system.common.enabled') : t('system.common.disabled') }}
                </span>
              </td>
              <td>{{ row.updatedAt }}</td>
              <td class="cell-actions">
                <button v-if="canUpdate" type="button" class="sys-link" @click="openEdit(row)">
                  {{ t('system.common.edit') }}
                </button>
                <button
                  v-if="canStatus"
                  type="button"
                  class="sys-link sys-link--danger"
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
      v-model="formVisible"
      :title="formMode === 'create' ? t('master.lineTemplates.createTitle') : t('master.lineTemplates.editTitle')"
      :confirm-loading="formSaving"
      @confirm="submitForm"
    >
      <div class="sys-form">
        <div class="sys-form__item">
          <label class="sys-form__label"><span class="req">*</span>{{ t('master.lineTemplates.code') }}</label>
          <input
            v-model="form.code"
            class="sys-input"
            :disabled="formMode === 'edit'"
            :placeholder="t('master.lineTemplates.codePlaceholder')"
            @blur="validateField('code')"
            @input="revalidate('code')"
          />
          <div v-if="fieldErrors.code" class="sys-form__error">{{ fieldErrors.code }}</div>
        </div>
        <div class="sys-form__item">
          <label class="sys-form__label"><span class="req">*</span>{{ t('master.lineTemplates.name') }}</label>
          <input
            v-model="form.name"
            class="sys-input"
            :placeholder="t('master.lineTemplates.namePlaceholder')"
            @blur="validateField('name')"
            @input="revalidate('name')"
          />
          <div v-if="fieldErrors.name" class="sys-form__error">{{ fieldErrors.name }}</div>
        </div>
        <div class="sys-form__item">
          <label class="sys-form__label"><span class="req">*</span>{{ t('master.lineTemplates.budgetType') }}</label>
          <div class="type-radio-group">
            <button
              v-for="opt in (['revenue','cost','salary','expense','stat'] as const)"
              :key="opt"
              type="button"
              class="type-radio"
              :class="{ active: form.budgetType === opt }"
              :disabled="formMode === 'edit'"
              @click="form.budgetType = opt"
            >
              {{ typeLabel[opt] }}
            </button>
          </div>
        </div>
        <div class="sys-form__item">
          <label class="sys-form__label">{{ t('master.lineTemplates.subjectCode') }}</label>
          <input v-model="form.subjectCode" class="sys-input" :placeholder="t('master.lineTemplates.subjectCodePlaceholder')" />
        </div>
        <div class="sys-form__item">
          <label class="sys-form__label">{{ t('master.lineTemplates.sortOrder') }}</label>
          <input v-model.number="form.sortOrder" type="number" class="sys-input" />
        </div>
        <div class="sys-form__item">
          <label class="sys-form__label">{{ t('master.lineTemplates.description') }}</label>
          <textarea v-model="form.description" class="sys-textarea" :placeholder="t('master.lineTemplates.descriptionPlaceholder')" />
        </div>
        <div v-if="formError" class="sys-form__error">{{ formError }}</div>
      </div>
    </SysModal>

    <!-- 启停确认弹窗 -->
    <SysModal
      v-model="statusVisible"
      :title="t('master.lineTemplates.statusTitle')"
      :confirm-loading="statusSaving"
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
  opacity: 0.6;
}
.cell-code {
  font-family: 'SF Mono', Menlo, Consolas, monospace;
  color: #1f3a5f;
  font-weight: 500;
}
</style>
