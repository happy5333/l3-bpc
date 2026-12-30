import { DomainError, ERROR_CODES } from '../../utils/errors.js';
import { AUDIT_MODULE, AUDIT_RESULT } from '../../models/role-permission.constants.js';

function isDuplicateEntry(error) {
  return error && error.code === 'ER_DUP_ENTRY';
}

export function createBudgetLineTemplateService({
  budgetLineTemplateRepository,
  budgetSubItemRepository,
  tenantRepository,
  withTransaction,
  auditService,
  fieldPermissionService,
}) {
  const MENU_CODE = 'master.line-templates';

  async function detail(tenantId, lineId) {
    const item = await budgetLineTemplateRepository.findById(tenantId, lineId);
    if (!item) throw new DomainError('预算行项目不存在', ERROR_CODES.LINE_TEMPLATE_NOT_FOUND);
    return item;
  }

  return {
    async list(tenantId, query = {}, userId = null) {
      const page = Math.max(1, Number(query.page ?? 1));
      const pageSize = Math.min(100, Math.max(1, Number(query.pageSize ?? 20)));
      const keyword = (query.keyword ?? '').trim();
      const status = query.status && query.status !== 'all' ? query.status : null;
      const budgetType = query.budgetType && query.budgetType !== 'all' ? query.budgetType : null;

      const { items, total } = await budgetLineTemplateRepository.list({
        tenantId,
        keyword,
        status,
        budgetType,
        limit: pageSize,
        offset: (page - 1) * pageSize,
      });

      const filtered = userId
        ? await fieldPermissionService.applyToItems(tenantId, userId, MENU_CODE, items)
        : items;

      return { items: filtered, total, page, pageSize };
    },

    async detail(tenantId, lineId, userId = null) {
      const item = await detail(tenantId, lineId);
      if (!userId) return item;
      const [filtered] = await fieldPermissionService.applyToItems(tenantId, userId, MENU_CODE, [item]);
      return filtered;
    },

    async create(tenantId, payload, auditContext) {
      const code = payload.code.trim().toUpperCase();
      const name = payload.name.trim();

      const lineId = await withTransaction(async (connection) => {
        const lockedTenant = await tenantRepository.lockTenant(connection, tenantId);
        if (!lockedTenant) throw new DomainError('租户不存在', ERROR_CODES.TENANT_CONTEXT_MISSING);

        let newId;
        try {
          newId = await budgetLineTemplateRepository.create(
            {
              tenantId,
              code,
              name,
              budgetType: payload.budgetType,
              subjectCode: payload.subjectCode?.trim() || null,
              description: payload.description?.trim() || null,
              sortOrder: payload.sortOrder ?? 0,
              enableSub: !!payload.enableSub,
              createdBy: auditContext?.actorUserId ?? null,
            },
            connection,
          );
        } catch (error) {
          if (isDuplicateEntry(error)) {
            throw new DomainError('预算行项目编码已存在', ERROR_CODES.LINE_TEMPLATE_CODE_DUPLICATE);
          }
          throw error;
        }

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.LINE_TEMPLATE,
          action: 'master.line-template.create',
          targetType: 'budget_line_template',
          targetId: newId,
          result: AUDIT_RESULT.SUCCESS,
          after: { code, name, budgetType: payload.budgetType },
        });

        return newId;
      });

      return detail(tenantId, lineId);
    },

    async update(tenantId, lineId, payload, auditContext) {
      const before = await detail(tenantId, lineId);

      const nextName = payload.name !== undefined ? payload.name.trim() : before.name;
      const nextSubjectCode =
        payload.subjectCode !== undefined ? (payload.subjectCode?.trim() || null) : before.subjectCode;
      const nextDescription =
        payload.description !== undefined ? (payload.description?.trim() || null) : before.description;
      const nextSortOrder = payload.sortOrder !== undefined ? payload.sortOrder : before.sortOrder;
      const nextEnableSub = payload.enableSub !== undefined ? !!payload.enableSub : !!before.enableSub;

      // code / budgetType 不可改（SPEC-010 §6.4）：body 带这两个字段时忽略并告警
      await withTransaction(async (connection) => {
        // 关闭"启用明细子项"前必须确认该行项目下没有任何子项
        if (before.enableSub && !nextEnableSub && budgetSubItemRepository) {
          const subCount = await budgetSubItemRepository.countByLine(tenantId, lineId, connection);
          if (subCount > 0) {
            throw new DomainError(
              '该行项目下已配置子项，请先删除全部子项后再关闭',
              ERROR_CODES.LINE_TEMPLATE_HAS_SUB_ITEMS,
            );
          }
        }

        await budgetLineTemplateRepository.updateInfo(
          {
            tenantId,
            lineId,
            name: nextName,
            subjectCode: nextSubjectCode,
            description: nextDescription,
            sortOrder: nextSortOrder,
            enableSub: nextEnableSub,
            updatedBy: auditContext?.actorUserId ?? null,
          },
          connection,
        );

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.LINE_TEMPLATE,
          action: 'master.line-template.update',
          targetType: 'budget_line_template',
          targetId: lineId,
          result: AUDIT_RESULT.SUCCESS,
          before: {
            name: before.name,
            subjectCode: before.subjectCode,
            description: before.description,
            sortOrder: before.sortOrder,
            enableSub: !!before.enableSub,
          },
          after: {
            name: nextName,
            subjectCode: nextSubjectCode,
            description: nextDescription,
            sortOrder: nextSortOrder,
            enableSub: nextEnableSub,
          },
        });
      });

      return detail(tenantId, lineId);
    },

    async setStatus(tenantId, lineId, status, auditContext) {
      const before = await detail(tenantId, lineId);

      if (before.status === status) return before;

      await withTransaction(async (connection) => {
        await budgetLineTemplateRepository.updateStatus(
          { tenantId, lineId, status, updatedBy: auditContext?.actorUserId ?? null },
          connection,
        );

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.LINE_TEMPLATE,
          action: 'master.line-template.status',
          targetType: 'budget_line_template',
          targetId: lineId,
          result: AUDIT_RESULT.SUCCESS,
          before: { status: before.status },
          after: { status },
        });
      });

      return detail(tenantId, lineId);
    },
  };
}
