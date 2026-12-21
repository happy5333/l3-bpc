<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import SysModal from '@/components/SysModal.vue';
import {
  createOrganization,
  deleteOrganization,
  fetchOrganizationTree,
  moveOrganization,
  updateOrganization,
  updateOrganizationStatus,
} from '@/api/system/organizations';
import { listUsers } from '@/api/system/users';
import type { OrganizationNode, SystemUser } from '@/types/system';
import { usePermissionStore } from '@/stores/permission';
import { validateCode, validateRequiredText } from '@/utils/form-validation';

const { t } = useI18n();
const permission = usePermissionStore();

const tree = ref<OrganizationNode[]>([]);
const total = ref(0);
const loading = ref(false);
const loadError = ref(false);
const keyword = ref('');
const collapsedIds = ref<number[]>([]);

const canCreate = computed(() => permission.has('org:create'));
const canUpdate = computed(() => permission.has('org:update'));
const canMove = computed(() => permission.has('org:move'));
const canStatus = computed(() => permission.has('org:status'));
const canDelete = computed(() => permission.has('org:delete'));

const userOptions = ref<SystemUser[]>([]);

function collectIds(nodes: OrganizationNode[], acc: number[] = []): number[] {
  for (const node of nodes) {
    acc.push(node.id);
    collectIds(node.children, acc);
  }

  return acc;
}

function flatten(nodes: OrganizationNode[], acc: OrganizationNode[] = []): OrganizationNode[] {
  for (const node of nodes) {
    acc.push(node);
    flatten(node.children, acc);
  }

  return acc;
}

const visibleRows = computed(() => {
  const rows: OrganizationNode[] = [];

  const walk = (nodes: OrganizationNode[]) => {
    for (const node of nodes) {
      rows.push(node);
      if (node.children.length > 0 && !collapsedIds.value.includes(node.id)) {
        walk(node.children);
      }
    }
  };

  walk(tree.value);

  return rows;
});

const allNodes = computed(() => flatten(tree.value));

async function loadTree() {
  loading.value = true;
  loadError.value = false;

  try {
    const result = await fetchOrganizationTree(keyword.value.trim() || undefined);
    tree.value = result.items;
    total.value = result.total;

    if (keyword.value.trim()) {
      collapsedIds.value = [];
    }
  } catch {
    loadError.value = true;
    tree.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

async function loadUsers() {
  try {
    const result = await listUsers({ page: 1, pageSize: 100, status: 'enabled' });
    userOptions.value = result.items;
  } catch {
    userOptions.value = [];
  }
}

function search() {
  loadTree();
}

function resetQuery() {
  keyword.value = '';
  loadTree();
}

function toggleNode(id: number) {
  collapsedIds.value = collapsedIds.value.includes(id)
    ? collapsedIds.value.filter((item) => item !== id)
    : [...collapsedIds.value, id];
}

function isCollapsed(id: number): boolean {
  return collapsedIds.value.includes(id);
}

/* ---------------- 新增 / 编辑 ---------------- */
const formVisible = ref(false);
const formMode = ref<'create' | 'edit'>('create');
const formSaving = ref(false);
const formError = ref('');
const parentNode = ref<OrganizationNode | null>(null);
const editing = ref<OrganizationNode | null>(null);
const form = reactive({
  code: '',
  name: '',
  type: 'department',
  leaderUserId: '',
  sortOrder: '0',
});
const fieldErrors = reactive({ code: '', name: '' });

function resetFieldErrors() {
  fieldErrors.code = '';
  fieldErrors.name = '';
}

/** 失焦即时校验，规则文案常显，出错就地转红 */
function validateField(field: 'code' | 'name'): boolean {
  if (field === 'code') {
    const code = form.code.trim();

    if (!code) {
      fieldErrors.code = t('system.common.required');
    } else if (!validateCode(code)) {
      fieldErrors.code = t('system.orgs.codeInvalid');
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

function openCreateRoot() {
  formMode.value = 'create';
  parentNode.value = null;
  editing.value = null;
  form.code = '';
  form.name = '';
  form.type = 'company';
  form.leaderUserId = '';
  form.sortOrder = '0';
  formError.value = '';
  resetFieldErrors();
  formVisible.value = true;
}

function openCreateChild(node: OrganizationNode) {
  formMode.value = 'create';
  parentNode.value = node;
  editing.value = null;
  form.code = '';
  form.name = '';
  form.type = 'department';
  form.leaderUserId = '';
  form.sortOrder = '0';
  formError.value = '';
  resetFieldErrors();
  formVisible.value = true;
}

function openEdit(node: OrganizationNode) {
  formMode.value = 'edit';
  editing.value = node;
  parentNode.value = null;
  form.code = node.code;
  form.name = node.name;
  form.type = node.type;
  form.leaderUserId = node.leaderUserId ? String(node.leaderUserId) : '';
  form.sortOrder = String(node.sortOrder);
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
      await createOrganization({
        parentId: parentNode.value?.id ?? null,
        code: form.code.trim(),
        name: form.name.trim(),
        type: form.type as 'company' | 'department',
        leaderUserId: form.leaderUserId ? Number(form.leaderUserId) : null,
        sortOrder: Number(form.sortOrder) || 0,
      });
      ElMessage.success(t('system.orgs.createSuccess'));
    } else if (editing.value) {
      await updateOrganization(editing.value.id, {
        name: form.name.trim(),
        leaderUserId: form.leaderUserId ? Number(form.leaderUserId) : null,
        sortOrder: Number(form.sortOrder) || 0,
      });
      ElMessage.success(t('system.orgs.updateSuccess'));
    }

    formVisible.value = false;
    await loadTree();
  } catch {
    // 错误提示由 http 拦截器统一处理
  } finally {
    formSaving.value = false;
  }
}

/* ---------------- 移动 ---------------- */
const moveVisible = ref(false);
const moveSaving = ref(false);
const moveTarget = ref<OrganizationNode | null>(null);
const moveParentId = ref('');

function isDescendant(candidate: OrganizationNode, node: OrganizationNode): boolean {
  return candidate.path.startsWith(node.path);
}

const moveOptions = computed(() => {
  if (!moveTarget.value) return [];

  return allNodes.value.filter(
    (node) => node.id !== moveTarget.value?.id && !isDescendant(node, moveTarget.value as OrganizationNode),
  );
});

function openMove(node: OrganizationNode) {
  moveTarget.value = node;
  moveParentId.value = node.parentId ? String(node.parentId) : '';
  moveVisible.value = true;
}

async function submitMove() {
  if (!moveTarget.value) return;

  moveSaving.value = true;

  try {
    await moveOrganization(moveTarget.value.id, moveParentId.value ? Number(moveParentId.value) : null);
    ElMessage.success(t('system.orgs.moveSuccess'));
    moveVisible.value = false;
    await loadTree();
  } finally {
    moveSaving.value = false;
  }
}

/* ---------------- 停用 / 删除 ---------------- */
async function toggleStatus(node: OrganizationNode) {
  try {
    await updateOrganizationStatus(node.id, node.status === 'enabled' ? 'disabled' : 'enabled');
    ElMessage.success(t('system.orgs.statusSuccess'));
    await loadTree();
  } catch {
    // 错误提示由 http 拦截器统一处理
  }
}

const deleteVisible = ref(false);
const deleteSaving = ref(false);
const deleteTarget = ref<OrganizationNode | null>(null);

function openDelete(node: OrganizationNode) {
  deleteTarget.value = node;
  deleteVisible.value = true;
}

async function submitDelete() {
  if (!deleteTarget.value) return;

  deleteSaving.value = true;

  try {
    await deleteOrganization(deleteTarget.value.id);
    ElMessage.success(t('system.orgs.deleteSuccess'));
    deleteVisible.value = false;
    await loadTree();
  } finally {
    deleteSaving.value = false;
  }
}

onMounted(async () => {
  await Promise.all([loadTree(), loadUsers()]);
});
</script>

<template>
  <div class="sys-page">
    <div class="sys-card">
      <div class="sys-toolbar">
        <div class="sys-toolbar__left">
          <input
            v-model="keyword"
            class="sys-input sys-input--search"
            :placeholder="t('system.orgs.searchPlaceholder')"
            @keyup.enter="search"
          />
          <button type="button" class="sys-btn sys-btn--primary" @click="search">
            {{ t('system.common.search') }}
          </button>
          <button type="button" class="sys-btn" @click="resetQuery">
            {{ t('system.common.reset') }}
          </button>
        </div>
        <div class="sys-toolbar__right">
          <button v-if="canCreate" type="button" class="sys-btn sys-btn--primary" @click="openCreateRoot">
            + {{ t('system.orgs.addRoot') }}
          </button>
        </div>
      </div>

      <div class="sys-table-wrap">
        <table class="sys-table">
          <thead>
            <tr>
              <th>{{ t('system.orgs.name') }}</th>
              <th>{{ t('system.orgs.code') }}</th>
              <th>{{ t('system.orgs.type') }}</th>
              <th>{{ t('system.orgs.leader') }}</th>
              <th>{{ t('system.orgs.memberCount') }}</th>
              <th>{{ t('system.common.status') }}</th>
              <th class="col-actions">{{ t('system.common.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td colspan="7" class="sys-empty">{{ t('system.common.loading') }}</td>
            </tr>
            <tr v-else-if="loadError">
              <td colspan="7" class="sys-empty">
                {{ t('system.errors.loadFailed') }}
                <button type="button" class="sys-btn sys-btn--text" @click="loadTree">
                  {{ t('system.common.retry') }}
                </button>
              </td>
            </tr>
            <tr v-else-if="visibleRows.length === 0">
              <td colspan="7" class="sys-empty">{{ t('system.common.empty') }}</td>
            </tr>
            <template v-else>
              <tr
                v-for="node in visibleRows"
                :key="node.id"
                :class="{ 'sys-tree-row--matched': node.matched }"
              >
                <td>
                  <span class="org-indent" :style="{ paddingLeft: `${(node.level - 1) * 18}px` }">
                    <span
                      class="sys-tree-toggle"
                      :class="{ 'is-open': !isCollapsed(node.id), 'is-hidden': node.children.length === 0 }"
                      @click="node.children.length && toggleNode(node.id)"
                    >
                      ▶
                    </span>
                    <span class="sys-tree-name">{{ node.name }}</span>
                  </span>
                </td>
                <td class="is-muted">{{ node.code }}</td>
                <td>
                  {{ node.type === 'company' ? t('system.orgs.company') : t('system.orgs.department') }}
                </td>
                <td class="is-muted">{{ node.leaderName || t('system.orgs.noLeader') }}</td>
                <td>{{ node.memberCount }}</td>
                <td>
                  <span
                    class="sys-tag"
                    :class="node.status === 'enabled' ? 'sys-tag--success' : 'sys-tag--info'"
                  >
                    {{ node.status === 'enabled' ? t('system.common.enabled') : t('system.common.disabled') }}
                  </span>
                </td>
                <td class="col-actions">
                  <button
                    v-if="canCreate && node.level < 10"
                    type="button"
                    class="sys-btn sys-btn--text"
                    @click="openCreateChild(node)"
                  >
                    {{ t('system.orgs.addChild') }}
                  </button>
                  <button v-if="canUpdate" type="button" class="sys-btn sys-btn--text" @click="openEdit(node)">
                    {{ t('system.common.edit') }}
                  </button>
                  <button v-if="canMove" type="button" class="sys-btn sys-btn--text" @click="openMove(node)">
                    {{ t('system.orgs.moveTitle') }}
                  </button>
                  <button v-if="canStatus" type="button" class="sys-btn sys-btn--text" @click="toggleStatus(node)">
                    {{ node.status === 'enabled' ? t('system.orgs.disable') : t('system.orgs.enable') }}
                  </button>
                  <button
                    v-if="canDelete"
                    type="button"
                    class="sys-btn sys-btn--text sys-btn--text-danger"
                    @click="openDelete(node)"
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
      :title="formMode === 'create' ? (parentNode ? t('system.orgs.addChild') : t('system.orgs.addRoot')) : t('system.orgs.editTitle')"
      :confirm-loading="formSaving"
      @close="formVisible = false"
      @confirm="submitForm"
    >
      <p v-if="parentNode" class="sys-form-hint">{{ parentNode.name }}</p>
      <div class="sys-form-row">
        <label>{{ t('system.orgs.code') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.code"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.code }"
          :disabled="formMode === 'edit'"
          :placeholder="t('system.orgs.codePlaceholder')"
          @input="revalidate('code')"
          @blur="formMode === 'create' && validateField('code')"
        />
        <span
          v-if="formMode === 'create'"
          class="sys-form-rule"
          :class="{ 'sys-form-rule--error': fieldErrors.code }"
        >
          {{ fieldErrors.code || t('system.orgs.codeHint') }}
        </span>
        <span v-else class="sys-form-rule">{{ t('system.orgs.codeLocked') }}</span>
      </div>
      <div class="sys-form-row">
        <label>{{ t('system.orgs.name') }}<span class="sys-form-required">*</span></label>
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
      <div v-if="formMode === 'create'" class="sys-form-row">
        <label>{{ t('system.orgs.type') }}</label>
        <select v-model="form.type" class="sys-select">
          <option value="company">{{ t('system.orgs.company') }}</option>
          <option value="department">{{ t('system.orgs.department') }}</option>
        </select>
        <span class="sys-form-hint">{{ t('system.orgs.typeLocked') }}</span>
      </div>
      <div class="sys-form-row">
        <label>{{ t('system.orgs.leader') }}</label>
        <select v-model="form.leaderUserId" class="sys-select">
          <option value="">-</option>
          <option v-for="user in userOptions" :key="user.id" :value="String(user.id)">
            {{ user.displayName || user.email }}
          </option>
        </select>
      </div>
      <p v-if="formError" class="sys-form-error">{{ formError }}</p>
    </SysModal>

    <SysModal
      v-if="moveVisible"
      :title="t('system.orgs.moveTitle')"
      :confirm-loading="moveSaving"
      @close="moveVisible = false"
      @confirm="submitMove"
    >
      <p class="sys-form-hint">{{ moveTarget?.name }}</p>
      <div class="sys-form-row">
        <label>{{ t('system.orgs.moveTarget') }}</label>
        <select v-model="moveParentId" class="sys-select">
          <option value="">{{ t('system.orgs.rootOption') }}</option>
          <option v-for="node in moveOptions" :key="node.id" :value="String(node.id)">
            {{ '　'.repeat(node.level - 1) }}{{ node.name }}
          </option>
        </select>
      </div>
    </SysModal>

    <SysModal
      v-if="deleteVisible"
      :title="t('system.common.deleteTitle')"
      :confirm-loading="deleteSaving"
      @close="deleteVisible = false"
      @confirm="submitDelete"
    >
      <p>{{ t('system.orgs.deleteConfirm', { name: deleteTarget?.name ?? '' }) }}</p>
    </SysModal>
  </div>
</template>

<style scoped>
.org-indent {
  display: inline-flex;
  align-items: center;
}

.sys-tree-toggle.is-hidden {
  visibility: hidden;
}
</style>
