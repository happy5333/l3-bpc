import { DomainError, ERROR_CODES } from '../../utils/errors.js';
import { AUDIT_MODULE, AUDIT_RESULT } from '../../models/role-permission.constants.js';

function isDuplicateEntry(error) {
  return error && error.code === 'ER_DUP_ENTRY';
}

// 校验填报方式与费用标准的组合合法性（SPEC-011 §5.3）
function assertStandardConsistency(fillMode, standardId) {
  if (fillMode === 'standard' && !standardId) {
    throw new DomainError('标准控制模式必须挂接费用标准', ERROR_CODES.SUB_ITEM_STANDARD_REQUIRED);
  }
  if (fillMode !== 'standard' && standardId) {
    throw new DomainError('手工/待定模式不允许挂接费用标准', ERROR_CODES.SUB_ITEM_STANDARD_FORBIDDEN);
  }
}

export function createBudgetSubItemService({
  budgetSubItemRepository,
  budgetLineTemplateRepository,
  tenantRepository,
  withTransaction,
  auditService,
  fieldPermissionService,
}) {
  const MENU_CODE = 'master.sub-items';

  async function detail(tenantId, id) {
    const item = await budgetSubItemRepository.findById(tenantId, id);
    if (!item) throw new DomainError('预算明细子项不存在', ERROR_CODES.SUB_ITEM_NOT_FOUND);
    return item;
  }

  async function assertLineExists(tenantId, lineTemplateId) {
    const line = await budgetLineTemplateRepository.findById(tenantId, lineTemplateId);
    if (!line) {
      throw new DomainError('所属行项目不存在', ERROR_CODES.SUB_ITEM_LINE_TEMPLATE_INVALID);
    }
    return line;
  }

  return {
    async list(tenantId, query = {}, userId = null) {
      const page = Math.max(1, Number(query.page ?? 1));
      const pageSize = Math.min(100, Math.max(1, Number(query.pageSize ?? 20)));
      const keyword = (query.keyword ?? '').trim();
      const status = query.status && query.status !== 'all' ? query.status : null;
      const lineTemplateId = Number(query.lineTemplateId);

      await assertLineExists(tenantId, lineTemplateId);

      const { items, total } = await budgetSubItemRepository.list({
        tenantId,
        lineTemplateId,
        keyword,
        status,
        limit: pageSize,
        offset: (page - 1) * pageSize,
      });

      const filtered = userId
        ? await fieldPermissionService.applyToItems(tenantId, userId, MENU_CODE, items)
        : items;

      return { items: filtered, total, page, pageSize };
    },

    async detail(tenantId, id, userId = null) {
      const item = await detail(tenantId, id);
      if (!userId) return item;
      const [filtered] = await fieldPermissionService.applyToItems(tenantId, userId, MENU_CODE, [item]);
      return filtered;
    },

    async create(tenantId, payload, auditContext) {
      const code = payload.code.trim().toUpperCase();
      const name = payload.name.trim();
      const fillMode = payload.fillMode;
      const standardId = fillMode === 'standard' ? Number(payload.standardId) : null;
      const dims = payload.dims ?? [];

      assertStandardConsistency(fillMode, standardId);
      await assertLineExists(tenantId, payload.lineTemplateId);

      const newId = await withTransaction(async (connection) => {
        const lockedTenant = await tenantRepository.lockTenant(connection, tenantId);
        if (!lockedTenant) throw new DomainError('租户不存在', ERROR_CODES.TENANT_CONTEXT_MISSING);

        let id;
        try {
          id = await budgetSubItemRepository.create(
            {
              tenantId,
              lineTemplateId: payload.lineTemplateId,
              code,
              name,
              unit: payload.unit,
              fillMode,
              dims,
              standardId,
              required: !!payload.required,
              inTotal: payload.inTotal !== false,
              sortOrder: payload.sortOrder ?? 0,
              description: payload.description?.trim() || null,
              createdBy: auditContext?.actorUserId ?? null,
            },
            connection,
          );
        } catch (error) {
          if (isDuplicateEntry(error)) {
            throw new DomainError('子项编码已存在', ERROR_CODES.SUB_ITEM_CODE_DUPLICATE);
          }
          throw error;
        }

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.SUB_ITEM,
          action: 'master.sub-item.create',
          targetType: 'budget_sub_item',
          targetId: id,
          result: AUDIT_RESULT.SUCCESS,
          after: { code, name, fillMode, dims, standardId },
        });

        return id;
      });

      return detail(tenantId, newId);
    },

    async update(tenantId, id, payload, auditContext) {
      const before = await detail(tenantId, id);

      const nextName = payload.name !== undefined ? payload.name.trim() : before.name;
      const nextUnit = payload.unit !== undefined ? payload.unit : before.unit;
      const nextFillMode = payload.fillMode !== undefined ? payload.fillMode : before.fillMode;
      const nextDims = payload.dims !== undefined && payload.dims !== null ? payload.dims : before.dims;
      const nextStandardId =
        nextFillMode === 'standard'
          ? (payload.standardId !== undefined ? Number(payload.standardId) : before.standardId)
          : null;
      const nextRequired = payload.required !== undefined ? !!payload.required : before.required;
      const nextInTotal = payload.inTotal !== undefined ? !!payload.inTotal : before.inTotal;
      const nextSortOrder = payload.sortOrder !== undefined ? payload.sortOrder : before.sortOrder;
      const nextDescription =
        payload.description !== undefined ? (payload.description?.trim() || null) : before.description;

      assertStandardConsistency(nextFillMode, nextStandardId);

      // code / lineTemplateId 不可改（SPEC-011 §5.4）
      await withTransaction(async (connection) => {
        await budgetSubItemRepository.updateInfo(
          {
            tenantId,
            id,
            name: nextName,
            unit: nextUnit,
            fillMode: nextFillMode,
            dims: nextDims,
            standardId: nextStandardId,
            required: nextRequired,
            inTotal: nextInTotal,
            sortOrder: nextSortOrder,
            description: nextDescription,
            updatedBy: auditContext?.actorUserId ?? null,
          },
          connection,
        );

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.SUB_ITEM,
          action: 'master.sub-item.update',
          targetType: 'budget_sub_item',
          targetId: id,
          result: AUDIT_RESULT.SUCCESS,
          before: {
            name: before.name,
            unit: before.unit,
            fillMode: before.fillMode,
            dims: before.dims,
            standardId: before.standardId,
          },
          after: {
            name: nextName,
            unit: nextUnit,
            fillMode: nextFillMode,
            dims: nextDims,
            standardId: nextStandardId,
          },
        });
      });

      return detail(tenantId, id);
    },

    async setStatus(tenantId, id, status, auditContext) {
      const before = await detail(tenantId, id);

      if (before.status === status) return before;

      if (before.referenced && status === 'disabled') {
        throw new DomainError('子项已被预算引用，不能停用', ERROR_CODES.SUB_ITEM_REFERENCED_LOCKED);
      }

      await withTransaction(async (connection) => {
        await budgetSubItemRepository.updateStatus(
          { tenantId, id, status, updatedBy: auditContext?.actorUserId ?? null },
          connection,
        );

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.SUB_ITEM,
          action: 'master.sub-item.status',
          targetType: 'budget_sub_item',
          targetId: id,
          result: AUDIT_RESULT.SUCCESS,
          before: { status: before.status },
          after: { status },
        });
      });

      return detail(tenantId, id);
    },

    async remove(tenantId, id, auditContext) {
      const before = await detail(tenantId, id);

      if (before.referenced) {
        throw new DomainError('子项已被预算引用，不能删除', ERROR_CODES.SUB_ITEM_REFERENCED_LOCKED);
      }

      await withTransaction(async (connection) => {
        await budgetSubItemRepository.remove({ tenantId, id }, connection);

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.SUB_ITEM,
          action: 'master.sub-item.delete',
          targetType: 'budget_sub_item',
          targetId: id,
          result: AUDIT_RESULT.SUCCESS,
          before: { code: before.code, name: before.name },
        });
      });

      return { id };
    },
  };
}
