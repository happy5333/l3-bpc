<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import MenuNavigator from './MenuNavigator.vue';
import FunctionPermissionTable from './FunctionPermissionTable.vue';
import FieldPermissionTable from './FieldPermissionTable.vue';
import DataScopePanel from './DataScopePanel.vue';
import {
  fetchRoleConfig,
  fetchPermissionCatalog,
  listDimensions,
  saveRoleConfig,
} from '@/api/system/permission-config';
import type {
  BaseScope,
  CatalogModule,
  DimensionPolicy,
  DimensionRule,
  DimensionSummary,
  FieldGrant,
  RolePermissionConfig,
} from '@/types/system';
import {
  isDimensionRuleComplete,
  normalizeFieldGrant,
  serializeConfig,
} from '@/utils/permission-rules';

type FieldFlag = 'canView' | 'canMask' | 'canEdit' | 'canExport';

const props = defineProps<{ roleId: number | string }>();
const emit = defineEmits<{ (e: 'close'): void; (e: 'saved'): void }>();

const { t } = useI18n();

const loading = ref(true);
const loadError = ref(false);const saving = ref(false);

const config = ref<RolePermissionConfig | null>(null);
const catalog = ref<CatalogModule[]>([]);
const dimensions = ref<DimensionSummary[]>([]);

const activeTab = ref<'perm' | 'scope'>('perm');
const subTab = ref<'func' | 'field'>('func');
const moduleCode = ref('');
const menuCode = ref('');

const draftFunction = ref<string[]>([]);
const draftFields = ref<FieldGrant[]>([]);
const draftScope = reactive<{
  baseScope: BaseScope;
  defaultDimensionPolicy: DimensionPolicy;
  dimensions: DimensionRule[];
}>({ baseScope: 'self', defaultDimensionPolicy: 'include', dimensions: [] });

const currentMenu = computed(() => {
  for (const module of catalog.value) {
    const menu = module.menus.find((item) => item.code === menuCode.value);
    if (menu) return menu;
  }

  return null;
});

const readOnly = computed(() => config.value?.role.readOnly ?? false);
const baseScopeLocked = computed(() => config.value?.role.baseScopeLocked ?? false);
const disabledFunctionCodes = computed(() => config.value?.disabledReferences.functionCodes ?? []);
const disabledFieldRefs = computed(() => config.value?.disabledReferences.fieldRefs ?? []);
const disabledDimensionCodes = computed(() => config.value?.disabledReferences.dimensionCodes ?? []);
const disabledValueRefs = computed(() => config.value?.disabledReferences.valueRefs ?? []);

const hasDisabledRefs = computed(
  () =>
    disabledFunctionCodes.value.length +
      disabledFieldRefs.value.length +
      disabledDimensionCodes.value.length +
      disabledValueRefs.value.length >
    0,
);

function applyConfig(next: RolePermissionConfig) {
  config.value = next;
  draftFunction.value = [...next.functionPermissions];
  draftFields.value = next.fieldPermissions.map((item) => ({ ...item }));
  draftScope.baseScope = next.dataScope.baseScope;
  draftScope.defaultDimensionPolicy = next.dataScope.defaultDimensionPolicy;
  draftScope.dimensions = next.dataScope.dimensions.map((rule) => ({
    ...rule,
    selection: { mode: rule.selection.mode, valueCodes: [...rule.selection.valueCodes] },
  }));
}

async function load() {
  loading.value = true;
  loadError.value = false;

  try {
    const [configResult, catalogResult, dimensionResult] = await Promise.all([
      fetchRoleConfig(props.roleId),
      fetchPermissionCatalog(),
      listDimensions(),
    ]);

    applyConfig(configResult);
    catalog.value = catalogResult.modules;
    dimensions.value = dimensionResult.dimensions;

    const firstModule = catalog.value[0];
    moduleCode.value = firstModule?.code ?? '';
    menuCode.value = firstModule?.menus[0]?.code ?? '';
  } catch {
    loadError.value = true;
  } finally {
    loading.value = false;
  }
}

/* ---------------- 功能权限 ---------------- */
function toggleFunction(code: string, checked: boolean) {
  if (disabledFunctionCodes.value.includes(code)) return;

  draftFunction.value = checked
    ? [...draftFunction.value, code]
    : draftFunction.value.filter((item) => item !== code);
}

function toggleFunctionAll(codes: string[], checked: boolean) {
  const allowed = codes.filter((code) => !disabledFunctionCodes.value.includes(code));

  if (checked) {
    draftFunction.value = [...new Set([...draftFunction.value, ...allowed])];
  } else {
    draftFunction.value = draftFunction.value.filter((code) => !allowed.includes(code));
  }
}

/* ---------------- 字段权限 ---------------- */
function fieldGrant(fieldCode: string): FieldGrant | undefined {
  return draftFields.value.find(
    (item) => item.menuCode === currentMenu.value?.code && item.fieldCode === fieldCode,
  );
}

function normalizeGrant(grant: FieldGrant): FieldGrant | null {
  return normalizeFieldGrant(grant);
}

function upsertGrant(grant: FieldGrant) {
  const normalized = normalizeGrant(grant);
  const rest = draftFields.value.filter(
    (item) => !(item.menuCode === grant.menuCode && item.fieldCode === grant.fieldCode),
  );

  draftFields.value = normalized ? [...rest, normalized] : rest;
}

function toggleField(fieldCode: string, flag: FieldFlag, value: boolean) {
  const menu = currentMenu.value;
  if (!menu) return;
  if (disabledFieldRefs.value.includes(`${menu.code}.${fieldCode}`)) return;

  const existing = fieldGrant(fieldCode) ?? {
    menuCode: menu.code,
    fieldCode,
    canView: false,
    canMask: false,
    canEdit: false,
    canExport: false,
  };

  const next: FieldGrant = { ...existing, [flag]: value };

  if (flag === 'canMask' && value) next.canEdit = false;
  if (flag === 'canEdit' && value) next.canMask = false;
  if (flag !== 'canView' && value) next.canView = true;

  upsertGrant(next);
}

function toggleFieldColumn(flag: FieldFlag, fieldCodes: string[], value: boolean) {
  for (const fieldCode of fieldCodes) {
    toggleField(fieldCode, flag, value);
  }
}

/* ---------------- 数据范围 ---------------- */
function changeRule(rule: DimensionRule) {
  const rest = draftScope.dimensions.filter((item) => item.dimensionCode !== rule.dimensionCode);
  draftScope.dimensions = [...rest, rule];
}

function removeRule(dimensionCode: string) {
  draftScope.dimensions = draftScope.dimensions.filter((item) => item.dimensionCode !== dimensionCode);
}

/* ---------------- 差异与保存 ---------------- */
function serialize(): string {
  return serializeConfig({
    functionPermissions: draftFunction.value,
    fieldPermissions: draftFields.value,
    baseScope: draftScope.baseScope,
    defaultDimensionPolicy: draftScope.defaultDimensionPolicy,
    dimensions: draftScope.dimensions,
  });
}

const baseline = ref('');

const dirty = computed(() => baseline.value !== '' && serialize() !== baseline.value);

// 同步到全局未保存追踪：退出登录 / 关闭页签时按 tabKey 弹确认
import { useUnsavedStore } from '@/stores/unsaved';
import { useAppTabsStore } from '@/stores/app-tabs';
const unsavedStore = useUnsavedStore();
const appTabs = useAppTabsStore();
watch(dirty, (val) => {
  const key = appTabs.activeKey;
  if (!key) return;
  if (val) unsavedStore.markDirty(key);
  else unsavedStore.clearDirty(key);
});

function resetDraft() {
  if (config.value) {
    applyConfig(config.value);
    baseline.value = serialize();
  }
}

async function save() {
  if (!config.value || readOnly.value) return;

  const invalid = draftScope.dimensions.find((rule) => !isDimensionRuleComplete(rule));

  if (invalid) {
    activeTab.value = 'scope';
    ElMessage.warning(t('system.drawer.valueRequired'));
    return;
  }

  saving.value = true;

  try {
    const result = await saveRoleConfig(props.roleId, {
      expectedVersion: config.value.version,
      functionPermissions: draftFunction.value,
      fieldPermissions: draftFields.value,
      dataScope: {
        baseScope: draftScope.baseScope,
        defaultDimensionPolicy: draftScope.defaultDimensionPolicy,
        dimensions: draftScope.dimensions,
      },
    });

    applyConfig(result.config);
    baseline.value = serialize();
    ElMessage.success(result.changed ? t('system.drawer.saved') : t('system.drawer.unchanged'));
    emit('saved');
  } catch (error) {
    const code = (error as { response?: { data?: { code?: number } } }).response?.data?.code;

    if (code === 1202) {
      ElMessage.warning(t('system.drawer.conflict'));
      await load();
      baseline.value = serialize();
    }
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  await load();
  baseline.value = serialize();
});
</script>

<template>
  <div class="perm-mask" @click.self="emit('close')">
    <section class="perm-drawer">
      <header class="perm-header">
        <div>
          <h2>{{ t('system.drawer.title') }}</h2>
          <p v-if="config" class="perm-subtitle">
            {{ t('system.drawer.subtitle', { name: config.role.name, code: config.role.code }) }}
          </p>
        </div>
        <div class="perm-header__right">
          <span v-if="dirty" class="dirty-dot">{{ t('system.drawer.unsaved') }}</span>
          <button type="button" class="sys-modal__close" @click="emit('close')">✕</button>
        </div>
      </header>

      <div v-if="config?.role.readOnly" class="readonly-banner">
        {{ t('system.drawer.superAdminReadOnly') }}
      </div>

      <div v-if="hasDisabledRefs" class="disabled-banner">
        <strong>{{ t('system.drawer.disabledTitle') }}</strong>
        <span class="disabled-hint">{{ t('system.drawer.disabledHint') }}</span>
        <div class="disabled-lines">
          <span v-if="disabledFunctionCodes.length">
            {{ t('system.drawer.disabledFunction') }}：{{ disabledFunctionCodes.join('、') }}
          </span>
          <span v-if="disabledFieldRefs.length">
            {{ t('system.drawer.disabledField') }}：{{ disabledFieldRefs.join('、') }}
          </span>
          <span v-if="disabledDimensionCodes.length">
            {{ t('system.drawer.disabledDimension') }}：{{ disabledDimensionCodes.join('、') }}
          </span>
          <span v-if="disabledValueRefs.length">
            {{ t('system.drawer.disabledValue') }}：
            {{ disabledValueRefs.map((item) => `${item.dimensionCode}.${item.valueCode}`).join('、') }}
          </span>
        </div>
      </div>

      <div class="perm-tabs">
        <button
          type="button"
          class="main-tab"
          :class="{ active: activeTab === 'perm' }"
          @click="activeTab = 'perm'"
        >
          {{ t('system.drawer.tabPerm') }}
        </button>
        <button
          type="button"
          class="main-tab"
          :class="{ active: activeTab === 'scope' }"
          @click="activeTab = 'scope'"
        >
          {{ t('system.drawer.tabScope') }}
        </button>
      </div>

      <div v-if="loading" class="perm-body perm-body--center">
        {{ t('system.common.loading') }}
      </div>
      <div v-else-if="loadError" class="perm-body perm-body--center">
        {{ t('system.drawer.loadFailed') }}
        <button type="button" class="sys-btn sys-btn--text" @click="load">
          {{ t('system.common.retry') }}
        </button>
      </div>

      <div v-else-if="activeTab === 'perm'" class="perm-body perm-body--split">
        <MenuNavigator
          v-model:module-code="moduleCode"
          v-model:menu-code="menuCode"
          :modules="catalog"
          :granted-codes="draftFunction"
        />
        <div class="perm-main">
          <div class="sub-tabs">
            <button
              type="button"
              class="sub-tab"
              :class="{ active: subTab === 'func' }"
              @click="subTab = 'func'"
            >
              {{ t('system.drawer.subFunc') }}
            </button>
            <button
              type="button"
              class="sub-tab"
              :class="{ active: subTab === 'field' }"
              @click="subTab = 'field'"
            >
              {{ t('system.drawer.subField') }}
            </button>
          </div>

          <div class="perm-scroll" :class="{ disabled: readOnly }">
            <FunctionPermissionTable
              v-if="subTab === 'func'"
              :menu="currentMenu"
              :granted-codes="draftFunction"
              :disabled-codes="disabledFunctionCodes"
              @toggle="toggleFunction"
              @toggle-all="toggleFunctionAll"
            />
            <FieldPermissionTable
              v-else
              :menu="currentMenu"
              :grants="draftFields"
              :disabled-refs="disabledFieldRefs"
              @toggle="toggleField"
              @toggle-column="toggleFieldColumn"
            />
          </div>
        </div>
      </div>

      <div v-else class="perm-body perm-body--scroll" :class="{ disabled: readOnly }">
        <DataScopePanel
          v-model:base-scope="draftScope.baseScope"
          v-model:default-policy="draftScope.defaultDimensionPolicy"
          :base-scope-locked="baseScopeLocked"
          :dimensions="dimensions"
          :rules="draftScope.dimensions"
          :disabled-dimension-codes="disabledDimensionCodes"
          :disabled-value-refs="disabledValueRefs"
          @change="changeRule"
          @remove="removeRule"
        />
      </div>

      <footer class="perm-footer">
        <button type="button" class="sys-btn" :disabled="saving" @click="resetDraft">
          {{ t('system.drawer.reset') }}
        </button>
        <div class="perm-footer__spacer" />
        <button type="button" class="sys-btn" @click="emit('close')">
          {{ t('system.common.close') }}
        </button>
        <button
          type="button"
          class="sys-btn sys-btn--primary"
          :disabled="saving || readOnly || loading"
          @click="save"
        >
          {{ saving ? t('system.drawer.saving') : t('system.drawer.save') }}
        </button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.perm-mask {
  position: fixed;
  inset: 0;
  background: rgba(17, 24, 39, 0.35);
  display: flex;
  justify-content: flex-end;
  z-index: 2100;
}

.perm-drawer {
  width: 800px;
  max-width: 100vw;
  height: 100vh;
  background: #fff;
  display: flex;
  flex-direction: column;
  box-shadow: -8px 0 32px rgba(17, 24, 39, 0.18);
}

.perm-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 16px 20px 12px;
}

.perm-header h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.perm-subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.perm-header__right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.dirty-dot {
  font-size: 12px;
  color: var(--warning, #b8610f);
  background: rgba(230, 126, 34, 0.12);
  padding: 2px 8px;
  border-radius: 10px;
}

.readonly-banner,
.disabled-banner {
  margin: 0 20px 10px;
  padding: 10px 12px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.6;
}

.readonly-banner {
  background: rgba(31, 58, 95, 0.06);
  color: var(--primary);
}

.disabled-banner {
  background: rgba(230, 126, 34, 0.08);
  color: #8a5210;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.disabled-hint {
  color: var(--text-secondary);
}

.disabled-lines {
  display: flex;
  flex-direction: column;
  gap: 2px;
  word-break: break-all;
}

.perm-tabs {
  display: flex;
  gap: 24px;
  padding: 0 20px;
  border-bottom: 1px solid var(--border-light);
}

.main-tab {
  position: relative;
  padding: 10px 0;
  border: none;
  background: transparent;
  font-size: 14px;
  color: var(--text-regular);
  font-family: inherit;
  cursor: pointer;
}

.main-tab.active {
  color: var(--primary);
  font-weight: 600;
}

.main-tab.active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  background: var(--primary);
}

.perm-body {
  flex: 1;
  min-height: 0;
}

.perm-body--center {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-secondary);
}

.perm-body--split {
  display: flex;
  min-height: 0;
}

.perm-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 0 20px;
}

.sub-tabs {
  display: flex;
  gap: 8px;
  padding: 10px 0 6px;
}

.sub-tab {
  height: 28px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: #fff;
  color: var(--text-regular);
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
}

.sub-tab.active {
  background: rgba(31, 58, 95, 0.08);
  border-color: rgba(31, 58, 95, 0.2);
  color: var(--primary);
  font-weight: 600;
}

.perm-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding-bottom: 12px;
}

.perm-body--scroll {
  overflow: auto;
  padding: 4px 20px 12px;
}

.perm-body.disabled,
.perm-scroll.disabled {
  opacity: 0.7;
  pointer-events: none;
}

.perm-footer {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 20px;
  border-top: 1px solid var(--border-light);
}

.perm-footer__spacer {
  flex: 1;
}
</style>
