export const ROLE_CODE = {
  SUPER_ADMIN: 'super_admin',
  BUDGET_ADMIN: 'budget_admin',
  APPROVER: 'approver',
  SUBMITTER: 'submitter',
};

export const RESERVED_ROLE_CODES = Object.values(ROLE_CODE);

export const BASE_SCOPES = ['self', 'org', 'subtree', 'all'];

export const DEFAULT_DIMENSION_POLICIES = ['include', 'exclude'];

export const DIMENSION_OPERATORS = ['include', 'exclude'];

export const SELECTION_MODES = ['explicit', 'all', 'all_except'];

export const ENTITY_STATUS = ['enabled', 'disabled'];

export const BUDGET_CYCLE_STATUSES = ['draft', 'open', 'locked', 'closed'];

export const CYCLE_STATUS_TRANSITIONS = {
  draft: ['open'],
  open: ['locked'],
  locked: ['closed'],
  closed: [],
};

export const ORGANIZATION_TYPES = ['company', 'department'];

export const MAX_ORGANIZATION_DEPTH = 10;

export const AUDIT_MODULE = {
  LOGIN: 'auth.login',
  PASSWORD: 'auth.password',
  USER: 'system.user',
  ROLE: 'system.role',
  ORG: 'system.org',
  CYCLE: 'system.cycle',
  PARAM: 'system.param',
  LINE_TEMPLATE: 'master.line-template',
  SUB_ITEM: 'master.sub-item',
  DIMENSION: 'master.dimension',
};

export const AUDIT_RESULT = {
  SUCCESS: 'success',
  FAILURE: 'failure',
};

export const PERMISSION_CODE = {
  ROLE_ASSIGN_PERM: 'role:assign-perm',
};

// 超管角色的字段授权由目录派生，固定为可查看/可编辑/可导出且不脱敏
export const SUPER_ADMIN_FIELD_GRANT = {
  canView: true,
  canMask: false,
  canEdit: true,
  canExport: true,
};
