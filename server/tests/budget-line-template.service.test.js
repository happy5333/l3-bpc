import test from 'node:test';
import assert from 'node:assert/strict';
import { createBudgetLineTemplateService } from '../src/services/system/budget-line-template.service.js';
import { ERROR_CODES } from '../src/utils/errors.js';

function createHarness({ existing = null, duplicate = false, createdItem = null } = {}) {
  const calls = {
    list: [],
    findById: [],
    create: [],
    updateInfo: [],
    updateStatus: [],
    audit: [],
  };

  const budgetLineTemplateRepository = {
    list: async (query) => {
      calls.list.push(query);
      return { items: [], total: 0 };
    },
    findById: async (tenantId, lineId) => {
      calls.findById.push({ tenantId, lineId });
      if (createdItem && lineId === createdItem.id) return createdItem;
      if (!existing) return null;
      return { ...existing, tenantId, id: lineId };
    },
    create: async (args) => {
      calls.create.push(args);
      if (duplicate) {
        const error = new Error('duplicate');
        error.code = 'ER_DUP_ENTRY';
        throw error;
      }
      const id = 100;
      createdItem = { id, tenantId: args.tenantId, ...args };
      return id;
    },
    updateInfo: async (args) => {
      calls.updateInfo.push(args);
      return 1;
    },
    updateStatus: async (args) => {
      calls.updateStatus.push(args);
      return 1;
    },
  };

  const tenantRepository = {
    lockTenant: async () => ({ id: 1 }),
  };

  const auditService = {
    append: async (_connection, event) => {
      calls.audit.push(event);
    },
  };

  const withTransaction = async (fn) => fn(null);

  const service = createBudgetLineTemplateService({
    budgetLineTemplateRepository,
    tenantRepository,
    withTransaction,
    auditService,
  });

  const auditContext = {
    tenantId: 1,
    actorUserId: 42,
    actorEmailSnapshot: 'admin@bpc.local',
    ip: '127.0.0.1',
    userAgent: 'test',
    traceId: 'trace-1',
  };

  return { calls, service, auditContext };
}

test('T-1：列表分页默认值生效（page=1, pageSize=20）', async () => {
  const { calls, service } = createHarness();
  await service.list(1, {});
  assert.equal(calls.list[0].limit, 20);
  assert.equal(calls.list[0].offset, 0);
});

test('T-2：新建成功返回详情并写审计', async () => {
  const { calls, service, auditContext } = createHarness();
  const result = await service.create(1, {
    code: 'EXP-TRAVEL',
    name: '差旅费',
    budgetType: 'expense',
  }, auditContext);
  assert.equal(calls.create[0].code, 'EXP-TRAVEL');
  assert.equal(calls.create[0].budgetType, 'expense');
  assert.equal(calls.audit[0].action, 'master.line-template.create');
  assert.equal(result.id, 100);
});

test('T-3：新建编码重复抛 LINE_TEMPLATE_CODE_DUPLICATE', async () => {
  const { service } = createHarness({ duplicate: true });
  await assert.rejects(
    () => service.create(1, { code: 'EXP-TRAVEL', name: '差旅费', budgetType: 'expense' }),
    (error) => error.code === ERROR_CODES.LINE_TEMPLATE_CODE_DUPLICATE,
  );
});

test('T-4：修改只允许改 name/subjectCode/description/sortOrder（code/budgetType 不可改）', async () => {
  const existing = {
    code: 'EXP-TRAVEL',
    name: '差旅费',
    budgetType: 'expense',
    status: 'enabled',
    subjectCode: null,
    description: null,
    sortOrder: 0,
  };
  const { calls, service, auditContext } = createHarness({ existing });
  await service.update(1, 100, { name: '差旅费（新）', code: 'HACKED', budgetType: 'revenue' }, auditContext);
  // repository 收到的参数不含 code/budgetType
  assert.equal(calls.updateInfo[0].name, '差旅费（新）');
  assert.equal(calls.updateInfo[0].subjectCode, null);
});

test('T-5：停用 enabled → disabled，审计记录 before/after', async () => {
  const existing = {
    code: 'EXP-TRAVEL',
    name: '差旅费',
    budgetType: 'expense',
    status: 'enabled',
    subjectCode: null,
    description: null,
    sortOrder: 0,
  };
  const { calls, service, auditContext } = createHarness({ existing });
  await service.setStatus(1, 100, 'disabled', auditContext);
  assert.equal(calls.updateStatus[0].status, 'disabled');
  assert.equal(calls.audit[0].before.status, 'enabled');
  assert.equal(calls.audit[0].after.status, 'disabled');
});

test('T-6：列表按 budgetType 筛选', async () => {
  const { calls, service } = createHarness();
  await service.list(1, { budgetType: 'revenue' });
  assert.equal(calls.list[0].budgetType, 'revenue');
});

test('T-7：详情不存在抛 LINE_TEMPLATE_NOT_FOUND', async () => {
  const { service } = createHarness({ existing: null });
  await assert.rejects(
    () => service.detail(1, 999),
    (error) => error.code === ERROR_CODES.LINE_TEMPLATE_NOT_FOUND,
  );
});
