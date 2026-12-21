<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import SysModal from '@/components/SysModal.vue';
import {
  assignUserRoles,
  createUser,
  listUsers,
  resetUserPassword,
  updateUser,
} from '@/api/system/users';
import { listRoles } from '@/api/system/roles';
import { fetchOrganizationTree } from '@/api/system/organizations';
import type { OrganizationNode, SystemRole, SystemUser } from '@/types/system';
import { usePermissionStore } from '@/stores/permission';
import { validateEmail, validatePassword, validateRequiredText } from '@/utils/form-validation';

interface OrgOption {
  id: number;
  label: string;
}

const { t } = useI18n();
const permission = usePermissionStore();

const rows = ref<SystemUser[]>([]);
const total = ref(0);
const loading = ref(false);
const loadError = ref(false);

const query = reactive({
  keyword: '',
  status: '',
  roleId: '',
  organizationId: '',
  includeSubtree: true,
  page: 1,
  pageSize: 20,
});

const roleOptions = ref<SystemRole[]>([]);
const orgOptions = ref<OrgOption[]>([]);

const canCreate = computed(() => permission.has('user:create'));
const canUpdate = computed(() => permission.has('user:update'));
const canResetPassword = computed(() => permission.has('user:reset-password'));

function flattenOrgs(nodes: OrganizationNode[], acc: OrgOption[] = []): OrgOption[] {
  for (const node of nodes) {
    acc.push({ id: node.id, label: `${'　'.repeat(node.level - 1)}${node.name}` });
    flattenOrgs(node.children, acc);
  }

  return acc;
}

async function loadOptions() {
  const [roles, tree] = await Promise.all([
    listRoles({ page: 1, pageSize: 100 }),
    fetchOrganizationTree(),
  ]);
  roleOptions.value = roles.items.filter((role) => role.status === 'enabled');
  orgOptions.value = flattenOrgs(tree.items);
}

async function loadUsers() {
  loading.value = true;
  loadError.value = false;

  try {
    const result = await listUsers({
      keyword: query.keyword || undefined,
      status: query.status || undefined,
      roleId: query.roleId ? Number(query.roleId) : undefined,
      organizationId: query.organizationId ? Number(query.organizationId) : undefined,
      includeSubtree: query.includeSubtree,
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
  loadUsers();
}

function resetQuery() {
  query.keyword = '';
  query.status = '';
  query.roleId = '';
  query.organizationId = '';
  query.includeSubtree = true;
  query.page = 1;
  loadUsers();
}

function changePage(delta: number) {
  const next = query.page + delta;
  if (next < 1 || (next - 1) * query.pageSize >= total.value) return;
  query.page = next;
  loadUsers();
}

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / query.pageSize)));

/* ---------------- 新增 / 编辑 ---------------- */
const formVisible = ref(false);
const formMode = ref<'create' | 'edit'>('create');
const formSaving = ref(false);
const editingId = ref<number | null>(null);
const formError = ref('');
const form = reactive({
  email: '',
  displayName: '',
  password: '',
  organizationId: '',
  status: 'enabled',
  roleIds: [] as number[],
});
const fieldErrors = reactive({ email: '', displayName: '', password: '' });

function resetFieldErrors() {
  fieldErrors.email = '';
  fieldErrors.displayName = '';
  fieldErrors.password = '';
}

/** 失焦即时校验，规则文案常显，出错就地转红 */
function validateField(field: 'email' | 'displayName' | 'password'): boolean {
  if (field === 'email') {
    const email = form.email.trim();

    if (!email) {
      fieldErrors.email = t('system.common.required');
    } else if (!validateEmail(email)) {
      fieldErrors.email = t('system.users.emailInvalid');
    } else {
      fieldErrors.email = '';
    }

    return !fieldErrors.email;
  }

  if (field === 'displayName') {
    const displayName = form.displayName.trim();

    if (!displayName) {
      fieldErrors.displayName = t('system.common.required');
    } else if (!validateRequiredText(displayName, 50)) {
      fieldErrors.displayName = t('system.common.tooLong', { max: 50 });
    } else {
      fieldErrors.displayName = '';
    }

    return !fieldErrors.displayName;
  }

  if (!form.password) {
    fieldErrors.password = t('system.common.required');
  } else if (!validatePassword(form.password)) {
    fieldErrors.password = t('system.users.passwordHint');
  } else {
    fieldErrors.password = '';
  }

  return !fieldErrors.password;
}

/** 已经报错的字段在继续输入时实时重算，改对了提示立即消失 */
function revalidate(field: 'email' | 'displayName' | 'password') {
  if (fieldErrors[field]) {
    validateField(field);
  }
}

function openCreate() {
  formMode.value = 'create';
  editingId.value = null;
  form.email = '';
  form.displayName = '';
  form.password = '';
  form.organizationId = '';
  form.status = 'enabled';
  form.roleIds = [];
  formError.value = '';
  resetFieldErrors();
  formVisible.value = true;
}

function openEdit(user: SystemUser) {
  formMode.value = 'edit';
  editingId.value = user.id;
  form.email = user.email;
  form.displayName = user.displayName;
  form.password = '';
  form.organizationId = user.organizationId ? String(user.organizationId) : '';
  form.status = user.status;
  form.roleIds = user.roles.map((role) => role.id);
  formError.value = '';
  resetFieldErrors();
  formVisible.value = true;
}

async function submitForm() {
  formError.value = '';

  if (formMode.value === 'create') {
    const emailValid = validateField('email');
    const passwordValid = validateField('password');

    if (!(validateField('displayName') && emailValid && passwordValid)) {
      formError.value = t('system.common.fixErrors');
      return;
    }

    if (form.roleIds.length === 0) {
      formError.value = t('system.users.roleRequired');
      return;
    }
  } else if (!validateField('displayName')) {
    formError.value = t('system.common.fixErrors');
    return;
  }

  formSaving.value = true;

  try {
    if (formMode.value === 'create') {
      await createUser({
        email: form.email.trim(),
        displayName: form.displayName.trim(),
        password: form.password,
        organizationId: form.organizationId ? Number(form.organizationId) : null,
        status: form.status,
        roleIds: form.roleIds,
      });
      ElMessage.success(t('system.users.createSuccess'));
    } else if (editingId.value) {
      await updateUser(editingId.value, {
        displayName: form.displayName.trim(),
        organizationId: form.organizationId ? Number(form.organizationId) : null,
        status: form.status,
      });
      ElMessage.success(t('system.users.updateSuccess'));
    }

    formVisible.value = false;
    await loadUsers();
  } catch {
    formError.value = '';
  } finally {
    formSaving.value = false;
  }
}

/* ---------------- 分配角色 ---------------- */
const rolesVisible = ref(false);
const rolesSaving = ref(false);
const rolesTarget = ref<SystemUser | null>(null);
const rolesDraft = ref<number[]>([]);

function openRoles(user: SystemUser) {
  rolesTarget.value = user;
  rolesDraft.value = user.roles.map((role) => role.id);
  rolesVisible.value = true;
}

function toggleRole(roleId: number, checked: boolean) {
  if (checked) {
    if (!rolesDraft.value.includes(roleId)) rolesDraft.value.push(roleId);
  } else {
    rolesDraft.value = rolesDraft.value.filter((id) => id !== roleId);
  }
}

async function submitRoles() {
  if (!rolesTarget.value) return;

  if (rolesDraft.value.length === 0) {
    ElMessage.warning(t('system.users.roleRequired'));
    return;
  }

  rolesSaving.value = true;

  try {
    await assignUserRoles(rolesTarget.value.id, rolesDraft.value);
    ElMessage.success(t('system.users.assignSuccess'));
    rolesVisible.value = false;
    await loadUsers();
  } finally {
    rolesSaving.value = false;
  }
}

/* ---------------- 重置密码 ---------------- */
const resetVisible = ref(false);
const resetSaving = ref(false);
const resetTarget = ref<SystemUser | null>(null);
const resetForm = reactive({ password: '', confirmPassword: '', operatorPassword: '' });
const resetError = ref('');

function openReset(user: SystemUser) {
  resetTarget.value = user;
  resetForm.password = '';
  resetForm.confirmPassword = '';
  resetForm.operatorPassword = '';
  resetError.value = '';
  resetVisible.value = true;
}

async function submitReset() {
  resetError.value = '';

  if (resetForm.password.length < 8) {
    resetError.value = t('system.users.passwordHint');
    return;
  }

  if (resetForm.password !== resetForm.confirmPassword) {
    resetError.value = t('system.users.passwordMismatch');
    return;
  }

  if (resetTarget.value) {
    resetSaving.value = true;

    try {
      await resetUserPassword(resetTarget.value.id, { ...resetForm });
      ElMessage.success(t('system.users.resetSuccess'));
      resetVisible.value = false;
    } finally {
      resetSaving.value = false;
    }
  }
}

async function toggleStatus(user: SystemUser) {
  const next = user.status === 'enabled' ? 'disabled' : 'enabled';

  try {
    await updateUser(user.id, { status: next });
    ElMessage.success(t('system.users.updateSuccess'));
    await loadUsers();
  } catch {
    // 错误提示由 http 拦截器统一处理
  }
}

function formatDateTime(value: string | null): string {
  if (!value) return '-';
  return new Date(value).toLocaleString();
}

onMounted(async () => {
  await Promise.all([loadOptions(), loadUsers()]);
});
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
            <option value="">{{ t('system.users.statusPlaceholder') }}</option>
            <option value="enabled">{{ t('system.common.enabled') }}</option>
            <option value="disabled">{{ t('system.common.disabled') }}</option>
          </select>
          <select v-model="query.roleId" class="sys-select">
            <option value="">{{ t('system.users.rolePlaceholder') }}</option>
            <option v-for="role in roleOptions" :key="role.id" :value="String(role.id)">
              {{ role.name }}
            </option>
          </select>
          <select v-model="query.organizationId" class="sys-select">
            <option value="">{{ t('system.users.orgPlaceholder') }}</option>
            <option v-for="org in orgOptions" :key="org.id" :value="String(org.id)">
              {{ org.label }}
            </option>
          </select>
          <label class="sys-checkbox-item">
            <input v-model="query.includeSubtree" type="checkbox" />
            {{ t('system.users.includeSubtree') }}
          </label>
          <button type="button" class="sys-btn sys-btn--primary" @click="search">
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
            @click="openCreate"
          >
            + {{ t('system.users.createTitle') }}
          </button>
        </div>
      </div>

      <div class="sys-table-wrap">
        <table class="sys-table">
          <thead>
            <tr>
              <th>{{ t('system.users.email') }}</th>
              <th>{{ t('system.users.displayName') }}</th>
              <th>{{ t('system.users.organization') }}</th>
              <th>{{ t('system.users.roles') }}</th>
              <th>{{ t('system.common.status') }}</th>
              <th>{{ t('system.users.lastLogin') }}</th>
              <th>{{ t('system.users.createdAt') }}</th>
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
                <button type="button" class="sys-btn sys-btn--text" @click="loadUsers">
                  {{ t('system.common.retry') }}
                </button>
              </td>
            </tr>
            <tr v-else-if="rows.length === 0">
              <td colspan="8" class="sys-empty">{{ t('system.common.empty') }}</td>
            </tr>
            <template v-else>
            <tr v-for="user in rows" :key="user.id">
              <td>{{ user.email }}</td>
              <td>{{ user.displayName || '-' }}</td>
              <td class="is-muted">{{ user.organizationName || '-' }}</td>
              <td>
                <span v-if="user.roles.length === 0" class="is-muted">
                  {{ t('system.users.noRoles') }}
                </span>
                <template v-else>
                  <span v-for="role in user.roles" :key="role.id" class="sys-tag role-tag">
                    {{ role.name }}
                  </span>
                </template>
              </td>
              <td>
                <span
                  class="sys-tag"
                  :class="user.status === 'enabled' ? 'sys-tag--success' : 'sys-tag--info'"
                >
                  {{ user.status === 'enabled' ? t('system.common.enabled') : t('system.common.disabled') }}
                </span>
              </td>
              <td class="is-muted">{{ formatDateTime(user.lastLoginAt) }}</td>
              <td class="is-muted">{{ formatDateTime(user.createdAt) }}</td>
              <td class="col-actions">
                <button v-if="canUpdate" type="button" class="sys-btn sys-btn--text" @click="openEdit(user)">
                  {{ t('system.common.edit') }}
                </button>
                <button v-if="canUpdate" type="button" class="sys-btn sys-btn--text" @click="openRoles(user)">
                  {{ t('system.users.assignTitle') }}
                </button>
                <button
                  v-if="canResetPassword"
                  type="button"
                  class="sys-btn sys-btn--text"
                  @click="openReset(user)"
                >
                  {{ t('system.users.resetTitle') }}
                </button>
                <button
                  v-if="canUpdate"
                  type="button"
                  class="sys-btn sys-btn--text"
                  :class="{ 'sys-btn--text-danger': user.status === 'enabled' }"
                  @click="toggleStatus(user)"
                >
                  {{ user.status === 'enabled' ? t('system.orgs.disable') : t('system.orgs.enable') }}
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
      :title="formMode === 'create' ? t('system.users.createTitle') : t('system.users.editTitle')"
      :confirm-loading="formSaving"
      @close="formVisible = false"
      @confirm="submitForm"
    >
      <div class="sys-form-row">
        <label>{{ t('system.users.email') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.email"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.email }"
          :disabled="formMode === 'edit'"
          :placeholder="t('system.users.emailPlaceholder')"
          @input="revalidate('email')"
          @blur="formMode === 'create' && validateField('email')"
        />
        <span class="sys-form-rule" :class="{ 'sys-form-rule--error': fieldErrors.email }">
          {{ fieldErrors.email || (formMode === 'edit' ? t('system.users.emailLocked') : t('system.users.emailHint')) }}
        </span>
      </div>
      <div class="sys-form-row">
        <label>{{ t('system.users.displayName') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.displayName"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.displayName }"
          @input="revalidate('displayName')"
          @blur="validateField('displayName')"
        />
        <span class="sys-form-rule" :class="{ 'sys-form-rule--error': fieldErrors.displayName }">
          {{ fieldErrors.displayName || t('system.common.nameHint', { max: 50 }) }}
        </span>
      </div>
      <div v-if="formMode === 'create'" class="sys-form-row">
        <label>{{ t('system.users.password') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.password"
          type="password"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.password }"
          @input="revalidate('password')"
          @blur="validateField('password')"
        />
        <span class="sys-form-rule" :class="{ 'sys-form-rule--error': fieldErrors.password }">
          {{ fieldErrors.password || t('system.users.passwordHint') }}
        </span>
      </div>
      <div class="sys-form-row">
        <label>{{ t('system.users.organization') }}</label>
        <select v-model="form.organizationId" class="sys-select">
          <option value="">-</option>
          <option v-for="org in orgOptions" :key="org.id" :value="String(org.id)">
            {{ org.label }}
          </option>
        </select>
      </div>
      <div class="sys-form-row">
        <label>{{ t('system.common.status') }}</label>
        <select v-model="form.status" class="sys-select">
          <option value="enabled">{{ t('system.common.enabled') }}</option>
          <option value="disabled">{{ t('system.common.disabled') }}</option>
        </select>
      </div>
      <div v-if="formMode === 'create'" class="sys-form-row">
        <label>{{ t('system.users.roles') }}</label>
        <div class="sys-checkbox-list">
          <label v-for="role in roleOptions" :key="role.id" class="sys-checkbox-item">
            <input
              type="checkbox"
              :checked="form.roleIds.includes(role.id)"
              @change="
                form.roleIds = ($event.target as HTMLInputElement).checked
                  ? [...form.roleIds, role.id]
                  : form.roleIds.filter((id) => id !== role.id)
              "
            />
            {{ role.name }}
          </label>
        </div>
      </div>
      <p v-if="formError" class="sys-form-error">{{ formError }}</p>
    </SysModal>

    <SysModal
      v-if="rolesVisible"
      :title="t('system.users.assignTitle')"
      :confirm-loading="rolesSaving"
      @close="rolesVisible = false"
      @confirm="submitRoles"
    >
      <p class="sys-form-hint">{{ rolesTarget?.email }}</p>
      <div class="sys-checkbox-list">
        <label v-for="role in roleOptions" :key="role.id" class="sys-checkbox-item">
          <input
            type="checkbox"
            :checked="rolesDraft.includes(role.id)"
            @change="toggleRole(role.id, ($event.target as HTMLInputElement).checked)"
          />
          {{ role.name }}
        </label>
      </div>
    </SysModal>

    <SysModal
      v-if="resetVisible"
      :title="t('system.users.resetTitle')"
      :confirm-loading="resetSaving"
      @close="resetVisible = false"
      @confirm="submitReset"
    >
      <p class="sys-form-hint">{{ resetTarget?.email }}</p>
      <div class="sys-form-row">
        <label>{{ t('system.users.newPassword') }}</label>
        <input v-model="resetForm.password" type="password" class="sys-input" />
      </div>
      <div class="sys-form-row">
        <label>{{ t('system.users.confirmPassword') }}</label>
        <input v-model="resetForm.confirmPassword" type="password" class="sys-input" />
      </div>
      <div class="sys-form-row">
        <label>{{ t('system.users.operatorPassword') }}</label>
        <input v-model="resetForm.operatorPassword" type="password" class="sys-input" />
        <span class="sys-form-hint">{{ t('system.users.operatorPasswordHint') }}</span>
      </div>
      <p v-if="resetError" class="sys-form-error">{{ resetError }}</p>
    </SysModal>
  </div>
</template>

<style scoped>
.role-tag + .role-tag {
  margin-left: 6px;
}
</style>
