<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import SysModal from '@/components/SysModal.vue';
import {
  createCycle,
  deleteCycle,
  listCycles,
  setCurrentCycle,
  updateCycle,
  updateCycleStatus,
} from '@/api/system/budget-cycles';
import type { BudgetCycle, BudgetCycleStatus } from '@/types/system';
import { usePermissionStore } from '@/stores/permission';
import { validateCode, validateDateRange, validateRequiredText } from '@/utils/form-validation';

const { t } = useI18n();
const permission = usePermissionStore();

const rows = ref<BudgetCycle[]>([]);
const total = ref(0);
const loading = ref(false);
const loadError = ref(false);
const query = reactive({ status: '', year: '' });

const canCreate = computed(() => permission.has('cycle:create'));
const canUpdate = computed(() => permission.has('cycle:update'));
const canStatus = computed(() => permission.has('cycle:status'));
const canSetCurrent = computed(() => permission.has('cycle:set-current'));
const canDelete = computed(() => permission.has('cycle:delete'));

const years = computed(() => {
  const set = new Set<number>();
  const currentYear = new Date().getFullYear();

  for (let year = currentYear - 3; year <= currentYear + 3; year += 1) set.add(year);

  return [...set].sort((a, b) => b - a);
});

function statusKey(status: BudgetCycleStatus): string {
  const map: Record<BudgetCycleStatus, string> = {
    draft: 'system.cycles.statusDraft',
    open: 'system.cycles.statusOpen',
    locked: 'system.cycles.statusLocked',
    closed: 'system.cycles.statusClosed',
  };

  return map[status];
}

function statusClass(status: BudgetCycleStatus): string {
  if (status === 'open') return 'sys-tag--success';
  if (status === 'locked') return 'sys-tag--warning';
  if (status === 'closed') return 'sys-tag--info';

  return '';
}

async function loadCycles() {
  loading.value = true;
  loadError.value = false;

  try {
    const result = await listCycles({
      status: query.status || undefined,
      year: query.year ? Number(query.year) : undefined,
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
  query.status = '';
  query.year = '';
  loadCycles();
}

/* ---------------- 新增 / 编辑 ---------------- */
const formVisible = ref(false);
const formMode = ref<'create' | 'edit'>('create');
const formSaving = ref(false);
const formError = ref('');
const editing = ref<BudgetCycle | null>(null);
const form = reactive({ code: '', name: '', startDate: '', endDate: '' });
const fieldErrors = reactive({ code: '', name: '', dates: '' });

function resetFieldErrors() {
  fieldErrors.code = '';
  fieldErrors.name = '';
  fieldErrors.dates = '';
}

/** 失焦即时校验，规则文案常显，出错就地转红 */
function validateField(field: 'code' | 'name' | 'dates'): boolean {
  if (field === 'code') {
    const code = form.code.trim();

    if (!code) {
      fieldErrors.code = t('system.common.required');
    } else if (!validateCode(code)) {
      fieldErrors.code = t('system.cycles.codeInvalid');
    } else {
      fieldErrors.code = '';
    }

    return !fieldErrors.code;
  }

  if (field === 'name') {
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

  if (!form.startDate || !form.endDate) {
    fieldErrors.dates = t('system.common.required');
  } else if (!validateDateRange(form.startDate, form.endDate)) {
    fieldErrors.dates = t('system.cycles.dateOrder');
  } else {
    fieldErrors.dates = '';
  }

  return !fieldErrors.dates;
}

/** 已经报错的字段在继续输入时实时重算，改对了提示立即消失 */
function revalidate(field: 'code' | 'name' | 'dates') {
  if (fieldErrors[field]) {
    validateField(field);
  }
}

function openCreate() {
  formMode.value = 'create';
  editing.value = null;
  form.code = '';
  form.name = '';
  form.startDate = '';
  form.endDate = '';
  formError.value = '';
  resetFieldErrors();
  formVisible.value = true;
}

function openEdit(cycle: BudgetCycle) {
  formMode.value = 'edit';
  editing.value = cycle;
  form.code = cycle.code;
  form.name = cycle.name;
  form.startDate = cycle.startDate;
  form.endDate = cycle.endDate;
  formError.value = '';
  resetFieldErrors();
  formVisible.value = true;
}

async function submitForm() {
  formError.value = '';

  const codeValid = formMode.value === 'create' ? validateField('code') : true;
  const nameValid = validateField('name');
  const datesValid = validateField('dates');

  if (!(codeValid && nameValid && datesValid)) {
    formError.value = t('system.common.fixErrors');
    return;
  }

  formSaving.value = true;

  try {
    if (formMode.value === 'create') {
      await createCycle({
        code: form.code.trim(),
        name: form.name.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
      });
      ElMessage.success(t('system.cycles.createSuccess'));
    } else if (editing.value) {
      await updateCycle(editing.value.id, {
        code: form.code.trim(),
        name: form.name.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
      });
      ElMessage.success(t('system.cycles.updateSuccess'));
    }

    formVisible.value = false;
    await loadCycles();
  } catch {
    // 错误提示由 http 拦截器统一处理
  } finally {
    formSaving.value = false;
  }
}

/* ---------------- 状态流转 / 当前周期 / 删除 ---------------- */
async function changeStatus(cycle: BudgetCycle, status: BudgetCycleStatus) {
  try {
    await updateCycleStatus(cycle.id, status);
    ElMessage.success(t('system.cycles.statusSuccess'));
    await loadCycles();
  } catch {
    // 错误提示由 http 拦截器统一处理
  }
}

async function toggleCurrent(cycle: BudgetCycle) {
  try {
    await setCurrentCycle(cycle.id, !cycle.isCurrent);
    ElMessage.success(t('system.cycles.currentSuccess'));
    await loadCycles();
  } catch {
    // 错误提示由 http 拦截器统一处理
  }
}

const deleteVisible = ref(false);
const deleteSaving = ref(false);
const deleteTarget = ref<BudgetCycle | null>(null);

function openDelete(cycle: BudgetCycle) {
  deleteTarget.value = cycle;
  deleteVisible.value = true;
}

async function submitDelete() {
  if (!deleteTarget.value) return;

  deleteSaving.value = true;

  try {
    await deleteCycle(deleteTarget.value.id);
    ElMessage.success(t('system.cycles.deleteSuccess'));
    deleteVisible.value = false;
    await loadCycles();
  } finally {
    deleteSaving.value = false;
  }
}

onMounted(loadCycles);
</script>

<template>
  <div class="sys-page">
    <div class="sys-card">
      <div class="sys-toolbar">
        <div class="sys-toolbar__left">
          <select v-model="query.status" class="sys-select" @change="loadCycles">
            <option value="">{{ t('system.cycles.statusPlaceholder') }}</option>
            <option value="draft">{{ t('system.cycles.statusDraft') }}</option>
            <option value="open">{{ t('system.cycles.statusOpen') }}</option>
            <option value="locked">{{ t('system.cycles.statusLocked') }}</option>
            <option value="closed">{{ t('system.cycles.statusClosed') }}</option>
          </select>
          <select v-model="query.year" class="sys-select" @change="loadCycles">
            <option value="">{{ t('system.cycles.yearPlaceholder') }}</option>
            <option v-for="year in years" :key="year" :value="String(year)">{{ year }}</option>
          </select>
          <button type="button" class="sys-btn" @click="resetQuery">
            {{ t('system.common.reset') }}
          </button>
        </div>
        <div class="sys-toolbar__right">
          <button v-if="canCreate" type="button" class="sys-btn sys-btn--primary" @click="openCreate">
            + {{ t('system.cycles.createTitle') }}
          </button>
        </div>
      </div>

      <div class="sys-table-wrap">
        <table class="sys-table">
          <thead>
            <tr>
              <th>{{ t('system.cycles.name') }}</th>
              <th>{{ t('system.cycles.code') }}</th>
              <th>{{ t('system.cycles.period') }}</th>
              <th>{{ t('system.common.status') }}</th>
              <th>{{ t('system.cycles.current') }}</th>
              <th class="col-actions">{{ t('system.common.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td colspan="6" class="sys-empty">{{ t('system.common.loading') }}</td>
            </tr>
            <tr v-else-if="loadError">
              <td colspan="6" class="sys-empty">
                {{ t('system.errors.loadFailed') }}
                <button type="button" class="sys-btn sys-btn--text" @click="loadCycles">
                  {{ t('system.common.retry') }}
                </button>
              </td>
            </tr>
            <tr v-else-if="rows.length === 0">
              <td colspan="6" class="sys-empty">{{ t('system.common.empty') }}</td>
            </tr>
            <template v-else>
              <tr v-for="cycle in rows" :key="cycle.id">
                <td>{{ cycle.name }}</td>
                <td class="is-muted">{{ cycle.code }}</td>
                <td>{{ cycle.startDate }} ~ {{ cycle.endDate }}</td>
                <td>
                  <span class="sys-tag" :class="statusClass(cycle.status)">
                    {{ t(statusKey(cycle.status)) }}
                  </span>
                </td>
                <td>
                  <span v-if="cycle.isCurrent" class="sys-tag sys-tag--success">
                    {{ t('system.cycles.current') }}
                  </span>
                  <span v-else class="is-muted">-</span>
                </td>
                <td class="col-actions">
                  <button
                    v-if="canUpdate && cycle.status === 'draft'"
                    type="button"
                    class="sys-btn sys-btn--text"
                    @click="openEdit(cycle)"
                  >
                    {{ t('system.common.edit') }}
                  </button>
                  <button
                    v-if="canStatus && cycle.status === 'draft'"
                    type="button"
                    class="sys-btn sys-btn--text"
                    @click="changeStatus(cycle, 'open')"
                  >
                    {{ t('system.cycles.open') }}
                  </button>
                  <button
                    v-if="canStatus && cycle.status === 'open'"
                    type="button"
                    class="sys-btn sys-btn--text"
                    @click="changeStatus(cycle, 'locked')"
                  >
                    {{ t('system.cycles.lock') }}
                  </button>
                  <button
                    v-if="canStatus && cycle.status === 'locked'"
                    type="button"
                    class="sys-btn sys-btn--text"
                    @click="changeStatus(cycle, 'closed')"
                  >
                    {{ t('system.cycles.close') }}
                  </button>
                  <button
                    v-if="canSetCurrent && cycle.status === 'open'"
                    type="button"
                    class="sys-btn sys-btn--text"
                    @click="toggleCurrent(cycle)"
                  >
                    {{ cycle.isCurrent ? t('system.cycles.unsetCurrent') : t('system.cycles.setCurrent') }}
                  </button>
                  <button
                    v-if="canDelete && cycle.status === 'draft'"
                    type="button"
                    class="sys-btn sys-btn--text sys-btn--text-danger"
                    @click="openDelete(cycle)"
                  >
                    {{ t('system.common.delete') }}
                  </button>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="sys-pager">
        <span>{{ t('system.common.total', { n: total }) }}</span>
      </div>
    </div>

    <SysModal
      v-if="formVisible"
      :title="formMode === 'create' ? t('system.cycles.createTitle') : t('system.cycles.editTitle')"
      :confirm-loading="formSaving"
      @close="formVisible = false"
      @confirm="submitForm"
    >
      <div class="sys-form-row">
        <label>{{ t('system.cycles.code') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.code"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.code }"
          :disabled="formMode === 'edit'"
          :placeholder="t('system.cycles.codePlaceholder')"
          @input="revalidate('code')"
          @blur="formMode === 'create' && validateField('code')"
        />
        <span
          v-if="formMode === 'create'"
          class="sys-form-rule"
          :class="{ 'sys-form-rule--error': fieldErrors.code }"
        >
          {{ fieldErrors.code || t('system.cycles.codeHint') }}
        </span>
        <span v-else class="sys-form-rule">{{ t('system.orgs.codeLocked') }}</span>
      </div>
      <div class="sys-form-row">
        <label>{{ t('system.cycles.name') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.name"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.name }"
          @input="revalidate('name')"
          @blur="validateField('name')"
        />
        <span class="sys-form-rule" :class="{ 'sys-form-rule--error': fieldErrors.name }">
          {{ fieldErrors.name || t('system.common.nameHint', { max: 100 }) }}
        </span>
      </div>
      <div class="sys-form-row">
        <label>{{ t('system.cycles.startDate') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.startDate"
          type="date"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.dates }"
          @change="revalidate('dates')"
          @blur="validateField('dates')"
        />
      </div>
      <div class="sys-form-row">
        <label>{{ t('system.cycles.endDate') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.endDate"
          type="date"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.dates }"
          @change="validateField('dates')"
          @blur="validateField('dates')"
        />
        <span class="sys-form-rule" :class="{ 'sys-form-rule--error': fieldErrors.dates }">
          {{ fieldErrors.dates || t('system.cycles.dateHint') }}
        </span>
      </div>
      <p v-if="formMode === 'edit'" class="sys-form-hint">{{ t('system.cycles.editOnlyDraft') }}</p>
      <p v-if="formError" class="sys-form-error">{{ formError }}</p>
    </SysModal>

    <SysModal
      v-if="deleteVisible"
      :title="t('system.common.deleteTitle')"
      :confirm-loading="deleteSaving"
      @close="deleteVisible = false"
      @confirm="submitDelete"
    >
      <p>{{ t('system.cycles.deleteConfirm', { name: deleteTarget?.name ?? '' }) }}</p>
    </SysModal>
  </div>
</template>
