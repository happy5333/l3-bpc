<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import SysModal from '@/components/SysModal.vue';
import {
  createDimension,
  createDimensionMember,
  deleteDimensionMember,
  listDimensionMembers,
  listDimensions,
  updateDimensionMember,
  updateDimensionMemberStatus,
} from '@/api/system/dimensions';
import type { BudgetDimension, BudgetDimensionMember, EntityStatus } from '@/types/system';
import { usePermissionStore } from '@/stores/permission';

const { t } = useI18n();
const permission = usePermissionStore();

const MENU = 'master.dimensions';

const canCreate = computed(() => permission.has('dimension:create'));
const canUpdate = computed(() => permission.has('dimension:update'));
const canStatus = computed(() => permission.has('dimension:status'));
const canDelete = computed(() => permission.has('dimension:delete'));

const visibleColCount = computed(() => {
  let n = 1; // 操作
  if (permission.canViewField(MENU, 'member_code')) n += 1;
  if (permission.canViewField(MENU, 'member_name')) n += 1;
  if (permission.canViewField(MENU, 'parent_id')) n += 1;
  if (permission.canViewField(MENU, 'status')) n += 1;
  return n;
});

/* ---------------- 左侧：维度库 ---------------- */
const dimensions = ref<BudgetDimension[]>([]);
const activeId = ref<number | null>(null);
const treeKeyword = ref('');
const treeLoading = ref(false);

const filteredDimensions = computed(() => {
  const kw = treeKeyword.value.trim().toLowerCase();
  if (!kw) return dimensions.value;
  return dimensions.value.filter(
    (d) => d.name.toLowerCase().includes(kw) || d.code.toLowerCase().includes(kw),
  );
});

const activeDimension = computed(
  () => dimensions.value.find((d) => d.id === activeId.value) ?? null,
);

async function loadDimensions(keepActive = true) {
  treeLoading.value = true;
  try {
    const result = await listDimensions();
    dimensions.value = result.items;
    const exists = keepActive && result.items.some((d) => d.id === activeId.value);
    if (!exists) {
      activeId.value = result.items.length > 0 ? result.items[0].id : null;
    }
    await loadMembers();
  } finally {
    treeLoading.value = false;
  }
}

function selectDimension(id: number) {
  if (id === activeId.value) return;
  activeId.value = id;
  query.keyword = '';
  query.status = 'all';
  query.page = 1;
  loadMembers();
}

/* ---------------- 右侧：成员表 ---------------- */
const rows = ref<BudgetDimensionMember[]>([]);
const memberOptions = ref<BudgetDimensionMember[]>([]);
const total = ref(0);
const loading = ref(false);
const loadError = ref(false);
const query = reactive({
  keyword: '',
  status: 'all' as 'all' | EntityStatus,
  page: 1,
  pageSize: 20 as number,
});

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / query.pageSize)));

async function loadMembers() {
  if (!activeId.value) {
    rows.value = [];
    total.value = 0;
    return;
  }
  loading.value = true;
  loadError.value = false;
  try {
    const result = await listDimensionMembers(activeId.value, {
      keyword: query.keyword || undefined,
      status: query.status,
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

// 上级候选人：仅顶级成员，且不能是自己
async function loadMemberOptions() {
  if (!activeId.value) {
    memberOptions.value = [];
    return;
  }
  const result = await listDimensionMembers(activeId.value, { pageSize: 100, status: 'all' });
  memberOptions.value = result.items;
}

const parentCandidates = computed(() =>
  memberOptions.value.filter(
    (m) => m.parentId === null && (!editing.value || m.id !== editing.value.id),
  ),
);

function search() {
  query.page = 1;
  loadMembers();
}

function resetQuery() {
  query.keyword = '';
  query.status = 'all';
  query.page = 1;
  loadMembers();
}

function changePage(delta: number) {
  const next = query.page + delta;
  if (next < 1 || next > totalPages.value) return;
  query.page = next;
  loadMembers();
}

/* ---------------- 维度新增 ---------------- */
const dimFormVisible = ref(false);
const dimFormSaving = ref(false);
const dimFormError = ref('');
const dimForm = reactive({ code: '', name: '', hasLevel: true, note: '' });
const dimFieldErrors = reactive({ code: '', name: '' });

function openCreateDimension() {
  dimForm.code = '';
  dimForm.name = '';
  dimForm.hasLevel = true;
  dimForm.note = '';
  dimFormError.value = '';
  dimFieldErrors.code = '';
  dimFieldErrors.name = '';
  dimFormVisible.value = true;
}

async function submitDimension() {
  dimFormError.value = '';
  dimFieldErrors.code = '';
  dimFieldErrors.name = '';
  if (!dimForm.code.trim()) dimFieldErrors.code = t('system.common.required');
  if (!dimForm.name.trim()) dimFieldErrors.name = t('system.common.required');
  if (dimFieldErrors.code || dimFieldErrors.name) {
    dimFormError.value = t('system.common.fixErrors');
    return;
  }
  dimFormSaving.value = true;
  try {
    const created = await createDimension({
      code: dimForm.code.trim().toUpperCase(),
      name: dimForm.name.trim(),
      hasLevel: dimForm.hasLevel,
      note: dimForm.note.trim() || null,
    });
    ElMessage.success(t('master.dimensions.createDimSuccess', { name: created.name }));
    dimFormVisible.value = false;
    activeId.value = created.id;
    await loadDimensions();
  } catch {
    // 错误提示由 http 拦截器统一处理
  } finally {
    dimFormSaving.value = false;
  }
}

/* ---------------- 成员新增 / 编辑 ---------------- */
const formVisible = ref(false);
const formMode = ref<'create' | 'edit'>('create');
const formSaving = ref(false);
const formError = ref('');
const editing = ref<BudgetDimensionMember | null>(null);
const form = reactive({
  memberCode: '',
  memberName: '',
  parentId: null as number | null,
  status: 'enabled' as EntityStatus,
});
const fieldErrors = reactive({ memberCode: '', memberName: '' });

async function openCreateMember() {
  if (!activeId.value) return;
  formMode.value = 'create';
  editing.value = null;
  form.memberCode = '';
  form.memberName = '';
  form.parentId = null;
  form.status = 'enabled';
  formError.value = '';
  fieldErrors.memberCode = '';
  fieldErrors.memberName = '';
  await loadMemberOptions();
  formVisible.value = true;
}

async function openEditMember(row: BudgetDimensionMember) {
  formMode.value = 'edit';
  editing.value = row;
  form.memberCode = row.memberCode;
  form.memberName = row.memberName;
  form.parentId = row.parentId;
  form.status = row.status;
  formError.value = '';
  fieldErrors.memberCode = '';
  fieldErrors.memberName = '';
  await loadMemberOptions();
  formVisible.value = true;
}

async function submitMember() {
  formError.value = '';
  fieldErrors.memberCode = '';
  fieldErrors.memberName = '';
  if (formMode.value === 'create' && !form.memberCode.trim()) {
    fieldErrors.memberCode = t('system.common.required');
  }
  if (!form.memberName.trim()) {
    fieldErrors.memberName = t('system.common.required');
  }
  if (fieldErrors.memberCode || fieldErrors.memberName) {
    formError.value = t('system.common.fixErrors');
    return;
  }
  if (!activeId.value) return;

  const canEdit = (field: string) => permission.canEditField(MENU, field);
  formSaving.value = true;
  try {
    if (formMode.value === 'create') {
      await createDimensionMember(activeId.value, {
        memberCode: form.memberCode.trim(),
        memberName: form.memberName.trim(),
        parentId: activeDimension.value?.hasLevel ? form.parentId : null,
        status: form.status,
      });
      ElMessage.success(t('master.dimensions.createMemberSuccess'));
    } else if (editing.value) {
      const payload: Parameters<typeof updateDimensionMember>[2] = {};
      if (canEdit('member_name')) payload.memberName = form.memberName.trim();
      if (canEdit('parent_id')) payload.parentId = activeDimension.value?.hasLevel ? form.parentId : null;
      if (canEdit('status')) payload.status = form.status;
      await updateDimensionMember(activeId.value, editing.value.id, payload);
      ElMessage.success(t('master.dimensions.updateMemberSuccess'));
    }
    formVisible.value = false;
    await loadDimensions();
  } catch {
    // 错误提示由 http 拦截器统一处理
  } finally {
    formSaving.value = false;
  }
}

/* ---------------- 启停 ---------------- */
const statusVisible = ref(false);
const statusSaving = ref(false);
const statusTarget = ref<BudgetDimensionMember | null>(null);
const nextStatus = ref<EntityStatus>('enabled');

function openStatus(row: BudgetDimensionMember) {
  statusTarget.value = row;
  nextStatus.value = row.status === 'enabled' ? 'disabled' : 'enabled';
  statusVisible.value = true;
}

async function submitStatus() {
  if (!statusTarget.value || !activeId.value) return;
  statusSaving.value = true;
  try {
    await updateDimensionMemberStatus(activeId.value, statusTarget.value.id, nextStatus.value);
    ElMessage.success(t('master.dimensions.statusSuccess'));
    statusVisible.value = false;
    await loadMembers();
  } finally {
    statusSaving.value = false;
  }
}

/* ---------------- 删除 ---------------- */
const deleteVisible = ref(false);
const deleteSaving = ref(false);
const deleteTarget = ref<BudgetDimensionMember | null>(null);

function openDelete(row: BudgetDimensionMember) {
  const dim = activeDimension.value;
  if (dim && dim.referencedCount > 0) {
    ElMessage.warning(
      t('master.dimensions.deleteBlocked', {
        name: dim.name,
        n: dim.referencedCount,
        names: dim.referencedBy.join('、'),
      }),
    );
    return;
  }
  deleteTarget.value = row;
  deleteVisible.value = true;
}

async function submitDelete() {
  if (!deleteTarget.value || !activeId.value) return;
  deleteSaving.value = true;
  try {
    await deleteDimensionMember(activeId.value, deleteTarget.value.id);
    ElMessage.success(t('master.dimensions.deleteSuccess'));
    deleteVisible.value = false;
    await loadDimensions();
  } catch {
    // 错误提示由 http 拦截器统一处理
  } finally {
    deleteSaving.value = false;
  }
}

onMounted(async () => {
  await loadDimensions(false);
});
</script>

<template>
  <div class="sys-page dimensions-page">
    <!-- 左侧：维度库 -->
    <aside class="sys-card side">
      <div class="side-head">
        <span class="side-head__title">
          <span class="bar"></span>
          {{ t('master.dimensions.dimTitle') }}
        </span>
        <button v-if="canCreate" type="button" class="sys-btn sys-btn--mini" @click="openCreateDimension">
          + {{ t('master.dimensions.createDimTitle') }}
        </button>
      </div>
      <div class="side-search">
        <input
          v-model="treeKeyword"
          class="sys-input sys-input--search"
          :placeholder="t('master.dimensions.dimSearchPlaceholder')"
          style="width: 100%"
        />
      </div>
      <div class="side-meta">
        {{ t('master.dimensions.dimCount', { n: filteredDimensions.length }) }}
      </div>
      <div class="tree">
        <div v-if="treeLoading" class="sys-empty">{{ t('system.common.loading') }}</div>
        <template v-else>
          <div
            v-for="dim in filteredDimensions"
            :key="dim.id"
            class="tree-node"
            :class="{ active: dim.id === activeId }"
            @click="selectDimension(dim.id)"
          >
            <span class="nm">{{ dim.name }}</span>
            <span
              v-if="permission.canViewField(MENU, 'code')"
              class="code"
            >{{ dim.code }}</span>
            <span v-if="dim.referencedCount === 0" class="off-tag">
              {{ t('master.dimensions.unreferenced') }}
            </span>
            <span class="cnt">{{ dim.memberCount }}</span>
          </div>
          <div v-if="filteredDimensions.length === 0" class="sys-empty">{{ t('system.common.empty') }}</div>
        </template>
      </div>
    </aside>

    <!-- 右侧：成员表 -->
    <section class="sys-card main">
      <div class="main-head">
        <div class="main-title">
          <span>{{ activeDimension?.name ?? '-' }}</span>
          <span class="sub">
            {{ t('master.dimensions.memberCount', { n: activeDimension?.memberCount ?? 0 }) }}
            <template v-if="activeDimension">
              ·
              {{
                activeDimension.referencedCount > 0
                  ? t('master.dimensions.referencedInfo', {
                      n: activeDimension.referencedCount,
                      names: activeDimension.referencedBy.join('、'),
                    })
                  : t('master.dimensions.notReferencedInfo')
              }}
            </template>
          </span>
        </div>
        <button
          type="button"
          class="icon-btn"
          :title="t('master.dimensions.refresh')"
          @click="loadDimensions()"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="23 4 23 10 17 10" />
            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
          </svg>
        </button>
      </div>

      <div class="sys-toolbar">
        <div class="sys-toolbar__left">
          <input
            v-model="query.keyword"
            class="sys-input sys-input--search"
            :placeholder="t('master.dimensions.keywordPlaceholder')"
            @keyup.enter="search"
          />
          <select v-model="query.status" class="sys-select" @change="search">
            <option value="all">{{ t('master.dimensions.allStatus') }}</option>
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
          <button
            v-if="canCreate"
            type="button"
            class="sys-btn sys-btn--primary"
            :disabled="!activeId"
            @click="openCreateMember"
          >
            + {{ t('master.dimensions.createMember') }}
          </button>
        </div>
      </div>

      <div class="hint-line">
        {{
          activeDimension?.hasLevel
            ? t('master.dimensions.hintLevel')
            : t('master.dimensions.hintFlat')
        }}
      </div>

      <div v-if="loadError" class="sys-empty">
        {{ t('system.common.loadError') }}
        <button type="button" class="sys-btn" @click="loadMembers">{{ t('system.common.retry') }}</button>
      </div>

      <div v-else class="sys-table-wrap">
        <table class="sys-table">
          <thead>
            <tr>
              <th v-if="permission.canViewField(MENU, 'member_code')" style="width: 120px">
                {{ t('master.dimensions.memberCode') }}
              </th>
              <th v-if="permission.canViewField(MENU, 'member_name')" style="width: 200px">
                {{ t('master.dimensions.memberName') }}
              </th>
              <th v-if="permission.canViewField(MENU, 'parent_id')" style="width: 140px">
                {{ t('master.dimensions.parentName') }}
              </th>
              <th v-if="permission.canViewField(MENU, 'status')" style="width: 90px">
                {{ t('system.common.status') }}
              </th>
              <th class="col-actions" style="width: 120px">{{ t('system.common.actions') }}</th>
            </tr>
          </thead>
          <tbody v-if="loading">
            <tr><td :colspan="visibleColCount" class="sys-empty">{{ t('system.common.loading') }}</td></tr>
          </tbody>
          <tbody v-else-if="rows.length === 0">
            <tr><td :colspan="visibleColCount" class="sys-empty">{{ t('master.dimensions.emptyMember') }}</td></tr>
          </tbody>
          <tbody v-else>
            <tr v-for="row in rows" :key="row.id" :class="{ 'row-off': row.status === 'disabled' }">
              <td v-if="permission.canViewField(MENU, 'member_code')" class="cell-code">
                {{ row.memberCode ?? '-' }}
              </td>
              <td v-if="permission.canViewField(MENU, 'member_name')" class="nm-cell">
                <span v-if="row.parentId !== null" class="child">└</span>
                <span class="nm">{{ row.memberName ?? '-' }}</span>
              </td>
              <td v-if="permission.canViewField(MENU, 'parent_id')">
                <span v-if="row.parentName" class="plain">{{ row.parentName }}</span>
                <span v-else class="is-muted">—</span>
              </td>
              <td v-if="permission.canViewField(MENU, 'status')">
                <span
                  class="sys-tag"
                  :class="row.status === 'enabled' ? 'sys-tag--success' : 'sys-tag--info'"
                  :style="canStatus ? 'cursor: pointer' : ''"
                  @click="canStatus && openStatus(row)"
                >
                  {{ row.status === 'enabled' ? t('system.common.enabled') : t('system.common.disabled') }}
                </span>
              </td>
              <td class="col-actions">
                <button
                  v-if="canUpdate"
                  type="button"
                  class="sys-btn sys-btn--text"
                  @click="openEditMember(row)"
                >
                  {{ t('system.common.edit') }}
                </button>
                <button
                  v-if="canDelete"
                  type="button"
                  class="sys-btn sys-btn--text sys-btn--text-danger"
                  @click="openDelete(row)"
                >
                  {{ t('system.common.delete') }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="sys-pager">
        <span>{{ t('system.common.total', { n: total }) }}</span>
        <span>{{ t('system.common.page', { n: query.page }) }} / {{ totalPages }}</span>
        <div class="sys-pager__spacer" />
        <select v-model.number="query.pageSize" class="sys-select" @change="search">
          <option :value="10">10</option>
          <option :value="20">20</option>
          <option :value="50">50</option>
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
    </section>

    <!-- 新增维度 -->
    <SysModal
      v-if="dimFormVisible"
      :title="t('master.dimensions.createDimTitle')"
      :confirm-loading="dimFormSaving"
      :width="'440px'"
      @close="dimFormVisible = false"
      @confirm="submitDimension"
    >
      <div v-if="permission.canViewField(MENU, 'code')" class="sys-form-row">
        <label>{{ t('master.dimensions.dimCode') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="dimForm.code"
          class="sys-input"
          :class="{ 'is-invalid': dimFieldErrors.code }"
          :disabled="!permission.canEditField(MENU, 'code')"
          :placeholder="t('master.dimensions.dimCodePlaceholder')"
        />
        <span class="sys-form-rule" :class="{ 'sys-form-rule--error': dimFieldErrors.code }">
          {{ dimFieldErrors.code || t('master.dimensions.dimCodeHint') }}
        </span>
      </div>
      <div v-if="permission.canViewField(MENU, 'name')" class="sys-form-row">
        <label>{{ t('master.dimensions.dimName') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="dimForm.name"
          class="sys-input"
          :class="{ 'is-invalid': dimFieldErrors.name }"
          :disabled="!permission.canEditField(MENU, 'name')"
          :placeholder="t('master.dimensions.dimNamePlaceholder')"
        />
        <span class="sys-form-rule" :class="{ 'sys-form-rule--error': dimFieldErrors.name }">
          {{ dimFieldErrors.name || t('system.common.nameHint', { max: 50 }) }}
        </span>
      </div>
      <div v-if="permission.canViewField(MENU, 'has_level')" class="sys-form-row">
        <label>{{ t('master.dimensions.hasLevel') }}</label>
        <select
          v-model="dimForm.hasLevel"
          class="sys-select"
          :disabled="!permission.canEditField(MENU, 'has_level')"
        >
          <option :value="true">{{ t('master.dimensions.hasLevelYes') }}</option>
          <option :value="false">{{ t('master.dimensions.hasLevelNo') }}</option>
        </select>
      </div>
      <div v-if="permission.canViewField(MENU, 'note')" class="sys-form-row">
        <label>{{ t('master.dimensions.note') }}</label>
        <input
          v-model="dimForm.note"
          class="sys-input"
          :disabled="!permission.canEditField(MENU, 'note')"
          :placeholder="t('master.dimensions.notePlaceholder')"
        />
      </div>
      <p v-if="dimFormError" class="sys-form-error">{{ dimFormError }}</p>
    </SysModal>

    <!-- 新增 / 编辑成员 -->
    <SysModal
      v-if="formVisible"
      :title="formMode === 'create' ? t('master.dimensions.createMember') : t('master.dimensions.editMember')"
      :confirm-loading="formSaving"
      @close="formVisible = false"
      @confirm="submitMember"
    >
      <div class="sys-form-row">
        <label>{{ t('master.dimensions.dimension') }}</label>
        <input
          class="sys-input"
          :value="`${activeDimension?.name ?? ''}（${activeDimension?.code ?? ''}）`"
          disabled
        />
      </div>
      <div v-if="permission.canViewField(MENU, 'member_code')" class="sys-form-row">
        <label>{{ t('master.dimensions.memberCode') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.memberCode"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.memberCode }"
          :disabled="formMode === 'edit' || !permission.canEditField(MENU, 'member_code')"
          :placeholder="t('master.dimensions.memberCodePlaceholder')"
        />
        <span class="sys-form-rule" :class="{ 'sys-form-rule--error': fieldErrors.memberCode }">
          {{ fieldErrors.memberCode || t('master.dimensions.memberCodeHint') }}
        </span>
      </div>
      <div v-if="permission.canViewField(MENU, 'member_name')" class="sys-form-row">
        <label>{{ t('master.dimensions.memberName') }}<span class="sys-form-required">*</span></label>
        <input
          v-model="form.memberName"
          class="sys-input"
          :class="{ 'is-invalid': fieldErrors.memberName }"
          :disabled="!permission.canEditField(MENU, 'member_name')"
          :placeholder="t('master.dimensions.memberNamePlaceholder')"
        />
        <span class="sys-form-rule" :class="{ 'sys-form-rule--error': fieldErrors.memberName }">
          {{ fieldErrors.memberName || t('system.common.nameHint', { max: 100 }) }}
        </span>
      </div>
      <div
        v-if="activeDimension?.hasLevel && permission.canViewField(MENU, 'parent_id')"
        class="sys-form-row"
      >
        <label>{{ t('master.dimensions.parentName') }}</label>
        <select
          v-model.number="form.parentId"
          class="sys-select"
          :disabled="!permission.canEditField(MENU, 'parent_id')"
        >
          <option :value="null">{{ t('master.dimensions.noParent') }}</option>
          <option v-for="opt in parentCandidates" :key="opt.id" :value="opt.id">
            {{ opt.memberName }}
          </option>
        </select>
        <span class="sys-form-rule">{{ t('master.dimensions.parentHint') }}</span>
      </div>
      <div v-if="permission.canViewField(MENU, 'status')" class="sys-form-row">
        <label>{{ t('system.common.status') }}</label>
        <select
          v-model="form.status"
          class="sys-select"
          :disabled="!permission.canEditField(MENU, 'status')"
        >
          <option value="enabled">{{ t('system.common.enabled') }}</option>
          <option value="disabled">{{ t('system.common.disabled') }}</option>
        </select>
      </div>
      <p v-if="formError" class="sys-form-error">{{ formError }}</p>
    </SysModal>

    <!-- 启停确认 -->
    <SysModal
      v-if="statusVisible"
      :title="t('master.dimensions.statusTitle')"
      :confirm-loading="statusSaving"
      @close="statusVisible = false"
      @confirm="submitStatus"
    >
      <p>
        {{
          t('master.dimensions.statusConfirm', {
            status: nextStatus === 'disabled' ? t('system.common.disabled') : t('system.common.enabled'),
            name: statusTarget?.memberName ?? '',
            code: statusTarget?.memberCode ?? '',
          })
        }}
      </p>
    </SysModal>

    <!-- 删除确认 -->
    <SysModal
      v-if="deleteVisible"
      :title="t('master.dimensions.deleteTitle')"
      :confirm-loading="deleteSaving"
      @close="deleteVisible = false"
      @confirm="submitDelete"
    >
      <p>
        {{
          t('master.dimensions.deleteConfirm', {
            name: deleteTarget?.memberName ?? '',
            code: deleteTarget?.memberCode ?? '',
          })
        }}
      </p>
    </SysModal>
  </div>
</template>

<style scoped>
.dimensions-page {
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
  justify-content: space-between;
  padding: 0 12px 0 14px;
  border-bottom: 1px solid #f2f6fc;
  gap: 8px;
}
.side-head__title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f3a5f;
  white-space: nowrap;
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
  gap: 6px;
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
.tree-node .off-tag {
  font-size: 11px;
  color: #c0c4cc;
  white-space: nowrap;
}
.tree-node .cnt {
  min-width: 20px;
  padding: 0 6px;
  border-radius: 9px;
  background: #f2f6fc;
  color: #909399;
  font-size: 11px;
  text-align: center;
  font-weight: 400;
}
.tree-node.active .cnt { background: #1f3a5f; color: #fff; }

.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.main-head {
  height: 50px; /* 与 .side-head 完全等高，左右两栏标题栏底边线在同一水平线 */
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 16px;
  border-bottom: 1px solid #f2f6fc;
}
.main-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 15px;
  font-weight: 600;
  color: #1f3a5f;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}
.main-title .sub {
  font-size: 12px;
  font-weight: 400;
  color: #909399;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.icon-btn {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  background: #fff;
  color: #606266;
  cursor: pointer;
}
.icon-btn:hover { border-color: #1f3a5f; color: #1f3a5f; }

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
.nm-cell .child { color: #c0c4cc; margin-right: 4px; }
.plain { color: #606266; font-size: 12.5px; }

.row-off td { color: #c0c4cc; }

.sys-btn--text-danger { color: #f56c6c; }
</style>
