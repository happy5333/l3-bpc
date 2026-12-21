<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import SysModal from '@/components/SysModal.vue';
import PermissionConfigDrawer from '@/views/system/permission-drawer/PermissionConfigDrawer.vue';
import { createRole, deleteRole, listRoles, updateRole } from '@/api/system/roles';
import type { SystemRole } from '@/types/system';
import { usePermissionStore } from '@/stores/permission';
import { validateCode, validateRequiredText } from '@/utils/form-validation';

const { t } = useI18n();
const permission = usePermissionStore();

const rows = ref<SystemRole[]>([]);
const total = ref(0);
const loading = ref(false);
const loadError = ref(false);

const query = reactive({ keyword: '', status: '', page: 1, pageSize: 20 });

const canCreate = computed(() => permission.has('role:create'));
const canUpdate = computed(() => permission.has('role:update'));
const canDelete = computed(() => permission.has('role:delete'));
const canAssign = computed(() => permission.has('role:assign-perm'));

async function loadRoles() {
  loading.value = true;
  loadError.value = false;

  try {
    const result = await listRoles({
      keyword: query.keyword || undefined,
      status: query.status || undefined,
      page: query.page,
      pageSize: query.pageSize,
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

function search() {
  query.page = 1;
  loadRoles();
}

function resetQuery() {
  query.keyword = '';
  query.status = '';
  query.page = 1;
  loadRoles();
}

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / query.pageSize)));

function changePage(delta: number) {
  const next = query.page + delta;
  if (next < 1 || (next - 1) * query.pageSize >= total.value) return;
  query.page = next;
  loadRoles();
}

function scopeLabel(scope: string) {
  return t(`system.scope.${scope}`);
}

/* ---------------- 新增 / 编辑 ---------------- */
const formVisible = ref(false);
const formMode = ref<'create' | 'edit'>('create');
const formSaving = ref(false);
const formError = ref('');
const editing = ref<SystemRole | null>(null);
const form = reactive({ code: '', name: '', description: '', status: 'enabled' });
const fieldErrors = reactive({ code: '', name: '' });

function resetFieldErrors() {
  fieldErrors.code = '';
  fieldErrors.name = '';
}

/** 失焦即时校验：规则文案常显，出错后就地转红，无需等提交 */
function validateField(field: 'code' | 'name'): boolean {
  if (field === 'code') {
    const code = form.code.trim();

    if (!code) {
      fieldErrors.code = t('system.common.required');
    } else if (!validateCode(code)) {
      fieldErrors.code = t('system.roles.codeInvalid');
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

/** 已经报错的字段在继续输入时实时重算，改对了提示立即消失 */
function revalidate(field: 'code' | 'name') {
  if (fieldErrors[field]) {
    validateField(field);
  }
}

function openCreate() {
  formMode.value = 'create';
  editing.value = null;
  form.code = '';
  form.name = '';
  form.description = '';
  form.status = 'enabled';
  formError.value = '';
  resetFieldErrors();
  formVisible.value = true;
}

function openEdit(role: SystemRole) {
  formMode.value = 'edit';
  editing.value = role;
  form.code = role.code;
  form.name = role.name;
  form.description = role.description;
  form.status = role.status;
  formError.value = '';
  resetFieldErrors();
  formVisible.value = true;
}

async function submitForm() {
  formError.value = '';

  const codeValid = formMode.value === 'create' ? validateField('code') : true;

  if (!(codeValid && validateField('name'))) {
    formError.value = t('system.common.fixErrors');
    return;
  }

  formSaving.value = true;

  try {
    if (formMode.value === 'create') {
      await createRole({ code: form.code.trim(), name: form.name.trim(), description: form.description });
      ElMessage.success(t('system.roles.createSuccess'));
    } else if (editing.value) {
      await updateRole(editing.value.id, {
        name: form.name.trim(),
        description: form.description,
        status: form.status,
      });
      ElMessage.success(t('system.roles.updateSuccess'));
    }

    formVisible.value = false;
    await loadRoles();
  } catch {
    // 错误提示由 http 拦截器统一处理
  } finally {
    formSaving.value = false;
  }
}

/* ---------------- 删除 ---------------- */
const deleteVisible = ref(false);
const deleteSaving = ref(false);
const deleteTarget = ref<SystemRole | null>(null);

function openDelete(role: SystemRole) {
  deleteTarget.value = role;
  deleteVisible.value = true;
}

async function submitDelete() {
  if (!deleteTarget.value) return;

  deleteSaving.value = true;

  try {
    await deleteRole(deleteTarget.value.id);
    ElMessage.success(t('system.roles.deleteSuccess'));
    deleteVisible.value = false;
    await loadRoles();
  } finally {
    deleteSaving.value = false;
  }
}

/* ---------------- 权限抽屉 ---------------- */
const drawerVisible = ref(false);
const drawerRole = ref<SystemRole | null>(null);

function openDrawer(role: SystemRole) {
  drawerRole.value = role;
  drawerVisible.value = true;
}

async function onDrawerSaved() {
  await loadRoles();
}

onMounted(loadRoles);
</script>

<template>
  <div class="sys-page">
    <div class="sys-card">
      <div class="sys-toolbar">
        <div class="sys-toolbar__left">
          <input
            v-model="query.keyword"
            class="sys-input sys-input--search"
            :placeholder="t('system.common.keywordPlaceholder')"
            @keyup.enter="search"
          />
          <select v-model="query.status" class="sys-select">
            <option value="">{{ t('system.roles.statusPlaceholder') }}</option>
            <option value="enabled">{{ t('system.common.enabled') }}</option>
            <option value="disabled">{{ t('system.common.disabled') }}</option>
          </select>
          <button type="button" class="sys-btn sys-btn--primary" @click="search">
            {{ t('system.common.search') }}
          </button>
          <button type="button" class="sys-btn" @click="resetQuery">
            {{ t('system.common.reset') }}
          </button>
        </div>
        <div class="sys-toolbar__right">
          <button v-if="canCreate" type="button" class="sys-btn sys-btn--primary" @click="openCreate">
            + {{ t('system.roles.createTitle') }}
          </button>
        </div>
      </div>

      <div class="sys-table-wrap">
        <table class="sys-table">
          <thead>
            <tr>
              <th>{{ t('system.roles.name') }}</th>
              <th>{{ t('system.roles.code') }}</th>
              <th>{{ t('system.roles.type') }}</th>
              <th>{{ t('system.roles.baseScope') }}</th>
              <th>{{ t('system.roles.userCount') }}</th>
              <th>{{ t('system.roles.dimensionCount') }}</th>
              <th>{{ t('system.common.status') }}</th>
              <th class="col-actions">{{ t('system.common.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td colspan="8" class="sys-empty">{{ t('system.common.loading') }}</td>
            </tr>
            <tr v-else-if="loadError">
              <td colspan="8" class="sys-empty">
                {{ t('system.errors.loadFailed') }}
                <button type="button" class="sys-btn sys-btn--text" @click="loadRoles">
                  {{ t('system.common.retry') }}
                </button>
              </td>
            </tr>
            <tr v-else-if="rows.length === 0">
              <td colspan="8" class="sys-empty">{{ t('system.common.empty') }}</td>
            </tr>
            <template v-else>
              <tr v-for="role in rows" :key="role.id">
                <td>{{ role.name }}</td>
                <td class="is-muted">{{ role.code }}</td>
                <td>
                  <span class="sys-tag" :class="role.isBuiltIn ? 'sys-tag--warning' : 'sys-tag--info'">
                    {{ role.isBuiltIn ? t('system.roles.builtIn') : t('system.roles.custom') }}
                  </span>
                </td>
                <td>{{ scopeLabel(role.baseScope) }}</td>
                <td>{{ role.userCount }}</td>
                <td>{{ role.dimensionCount }}</td>
                <td>
                  <span
                    class="sys-tag"
                    :class="role.status === 'enabled' ? 'sys-tag--success' : 'sys-tag--info'"
                  >
                    {{ role.status === 'enabled' ? t('system.common.enabled') : t('system.common.disabled') }}
                  </span>
                </td>
                <td class="col-actions">
                  <button
                    v-if="canAssign"
                    type="button"
                    class="sys-btn sys-btn--text"
                    @click="openDrawer(role)"
                  >
                    {{ t('system.roles.configPermission') }}
                  </button>
                  <button v-if="canUpdate" type="button" class="sys-btn sys-btn--text" @click="openEdit(role)">
                    {{ t('system.common.edit') }}
                  </button>
                  <button
                    v-if="canDelete"
                    type="button"
                    class="sys-btn sys-btn--text sys-btn--text-danger"
                    :disabled="role.isBuiltIn"
                    :title="role.isBuiltIn ? t('system.roles.builtInReadonly') : ''"
                    @click="openDelete(role)"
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
        <span>{{ t('system.common.page', { n: query.page }) }} / {{ totalPages }}</span>
        <div class="sys-pager__spacer" />
        <select v-model.number="query.pageSize" class="sys-select" @change="search">
          <option :value="20">20</option>
          <option :value="50">50</option>
          <option :value="100">100</option>
        </select>
        <button
          type="button"
          class="sys-btn sys-btn--mini"
          :disabled="query.page <= 1"
          @click="changePage(-1)"
        >
          {{ t('system.common.prev') }}
        </button>
        <button
          type="button"
          class="sys-btn sys-btn--mini"
          :disabled="query.page >= totalPages"
          @click="changePage(1)"
        >
          {{ t('system.common.next') }}
        </button>
      </div>
    </div>

    <SysModal
      v-if="formVisible"
      :title="formMode === 'create' ? t('system.roles.createTitle') : t('system.roles.editTitle')"
      :confirm-loading="formSaving"
      @close="formVisible = false"
      @confirm="submitForm"
    >
      <div class="sys-form-row">
        <label>{{ t('system.roles.code') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.code"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.code }"
          :disabled="formMode === 'edit'"
          :placeholder="t('system.roles.codePlaceholder')"
          @input="revalidate('code')"
          @blur="formMode === 'create' && validateField('code')"
        />
        <span
          v-if="formMode === 'create'"
          class="sys-form-rule"
          :class="{ 'sys-form-rule--error': fieldErrors.code }"
        >
          {{ fieldErrors.code || t('system.roles.codeHint') }}
        </span>
      </div>
      <div class="sys-form-row">
        <label>{{ t('system.roles.name') }}<span class="sys-form-required">*</span></label>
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
        <label>{{ t('system.roles.description') }}</label>
        <textarea v-model="form.description" class="sys-input" />
      </div>
      <div v-if="formMode === 'edit'" class="sys-form-row">
        <label>{{ t('system.common.status') }}</label>
        <select v-model="form.status" class="sys-select">
          <option value="enabled">{{ t('system.common.enabled') }}</option>
          <option value="disabled">{{ t('system.common.disabled') }}</option>
        </select>
      </div>
      <p v-if="formError" class="sys-form-error">{{ formError }}</p>
    </SysModal>

    <SysModal
      v-if="deleteVisible"
      :title="t('system.common.deleteTitle')"
      :confirm-loading="deleteSaving"
      @close="deleteVisible = false"
      @confirm="submitDelete"
    >
      <p>{{ t('system.roles.deleteConfirm', { name: deleteTarget?.name ?? '' }) }}</p>
    </SysModal>

    <PermissionConfigDrawer
      v-if="drawerVisible && drawerRole"
      :role-id="drawerRole.id"
      @close="drawerVisible = false"
      @saved="onDrawerSaved"
    />
  </div>
</template>
