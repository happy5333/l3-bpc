/** 系统管理相关类型（与 L3-BPC-SPEC-004 / L3-BPC-SPEC-005 后端契约对齐） */

export type EntityStatus = 'enabled' | 'disabled';
export type OrganizationType = 'company' | 'department';
export type BudgetCycleStatus = 'draft' | 'open' | 'locked' | 'closed';
export type BaseScope = 'self' | 'org' | 'subtree' | 'all';
export type DimensionPolicy = 'include' | 'exclude';
export type SelectionMode = 'explicit' | 'all' | 'all_except';

/** L3-BPC-SPEC-010 预算行项目主数据 */
export type BudgetLineTemplateType = 'revenue' | 'cost' | 'salary' | 'expense' | 'stat';

export interface BudgetLineTemplate {
  id: number;
  tenantId: number;
  code: string;
  name: string;
  budgetType: BudgetLineTemplateType;
  status: EntityStatus;
  subjectCode: string | null;
  description: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface PageResult<T> {
  items: T[];
  total: number;
  page?: number;
  pageSize?: number;
}

export interface RoleBrief {
  id: number;
  code: string;
  name: string;
  isBuiltIn?: boolean;
  baseScope?: BaseScope;
}

export interface SystemUser {
  id: number;
  email: string;
  displayName: string;
  organizationId: number | null;
  organizationName: string | null;
  organizationPath: string | null;
  status: EntityStatus;
  lastLoginAt: string | null;
  createdAt: string;
  roles: RoleBrief[];
}

export interface SystemRole {
  id: number;
  code: string;
  name: string;
  description: string;
  isBuiltIn: boolean;
  status: EntityStatus;
  baseScope: BaseScope;
  defaultDimensionPolicy: DimensionPolicy;
  configVersion: number;
  userCount: number;
  dimensionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationNode {
  id: number;
  parentId: number | null;
  code: string;
  name: string;
  type: OrganizationType;
  leaderUserId: number | null;
  leaderName: string | null;
  leaderStatus: EntityStatus | null;
  sortOrder: number;
  level: number;
  path: string;
  status: EntityStatus;
  memberCount: number;
  matched?: boolean;
  children: OrganizationNode[];
}

export interface BudgetCycle {
  id: number;
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  status: BudgetCycleStatus;
  isCurrent: boolean;
}

export interface CycleOption {
  id: number;
  code: string;
  name: string;
  status: BudgetCycleStatus;
  isCurrent: boolean;
}

export interface CatalogAction {
  code: string;
  nameKey: string;
}

export interface CatalogField {
  code: string;
  nameKey: string;
}

export interface CatalogMenu {
  code: string;
  nameKey: string;
  actions: CatalogAction[];
  fields: CatalogField[];
}

export interface CatalogModule {
  code: string;
  nameKey: string;
  menus: CatalogMenu[];
}

export interface PermissionCatalog {
  modules: CatalogModule[];
}

export interface DimensionSummary {
  code: string;
  nameKey: string;
  valueCount: number;
  matchedBy: 'none' | 'name' | 'value' | 'both';
}

export interface DimensionValue {
  code: string;
  label: string;
}

export interface FieldGrant {
  menuCode: string;
  fieldCode: string;
  canView: boolean;
  canMask: boolean;
  canEdit: boolean;
  canExport: boolean;
}

export interface DimensionRule {
  dimensionCode: string;
  operator: DimensionPolicy;
  selection: {
    mode: SelectionMode;
    valueCodes: string[];
  };
}

export interface RoleConfigRole {
  id: string;
  name: string;
  code: string;
  isBuiltIn: boolean;
  status: EntityStatus;
  readOnly: boolean;
  baseScopeLocked: boolean;
}

export interface DisabledReferences {
  functionCodes: string[];
  fieldRefs: string[];
  dimensionCodes: string[];
  valueRefs: { dimensionCode: string; valueCode: string }[];
}

export interface RolePermissionConfig {
  role: RoleConfigRole;
  version: number;
  functionPermissions: string[];
  fieldPermissions: FieldGrant[];
  dataScope: {
    baseScope: BaseScope;
    defaultDimensionPolicy: DimensionPolicy;
    dimensions: DimensionRule[];
  };
  disabledReferences: DisabledReferences;
}

export interface SavePermissionConfigPayload {
  expectedVersion: number;
  functionPermissions: string[];
  fieldPermissions: FieldGrant[];
  dataScope: RolePermissionConfig['dataScope'];
}

export interface SavePermissionConfigResult {
  changed: boolean;
  savedAt: string;
  config: RolePermissionConfig;
}

export interface UserProfileDetail {
  id: number;
  email: string;
  displayName: string;
  tenantId: number;
  organizationId: number | null;
  status: EntityStatus;
  lastLoginAt: string | null;
  createdAt: string;
  roles: RoleBrief[];
  effectivePermissions: string[] | null;
  permissionsDeterminable: boolean;
}
