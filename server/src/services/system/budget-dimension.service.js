import { DomainError, ERROR_CODES } from '../../utils/errors.js';
import { AUDIT_MODULE, AUDIT_RESULT } from '../../models/role-permission.constants.js';

function isDuplicateEntry(error) {
  return error && error.code === 'ER_DUP_ENTRY';
}

export function createBudgetDimensionService({
  budgetDimensionRepository,
  tenantRepository,
  withTransaction,
  auditService,
  fieldPermissionService,
}) {
  const MENU_CODE = 'master.dimensions';

  async function requireDimension(tenantId, dimensionId) {
    const dimension = await budgetDimensionRepository.findDimensionById(tenantId, dimensionId);
    if (!dimension) {
      throw new DomainError('预算维度不存在', ERROR_CODES.BUDGET_DIMENSION_NOT_FOUND);
    }
    return dimension;
  }

  async function requireMember(tenantId, dimensionId, memberId) {
    const member = await budgetDimensionRepository.findMemberById(tenantId, dimensionId, memberId);
    if (!member) {
      throw new DomainError('维度成员不存在', ERROR_CODES.BUDGET_DIMENSION_MEMBER_NOT_FOUND);
    }
    return member;
  }

  /**
   * 上级成员合法性（SPEC-012 §3.4）：
   * ① 维度必须开启层级；② 上级属于同维度；③ 上级必须是顶级成员（只允许两层）；④ 不能是自己。
   */
  async function assertParentValid(tenantId, dimension, parentId, selfId, connection) {
    if (parentId == null) return;
    if (!dimension.hasLevel) {
      throw new DomainError(
        `维度「${dimension.name}」未开启层级，不能设置上级成员`,
        ERROR_CODES.BUDGET_DIMENSION_PARENT_INVALID,
      );
    }
    if (selfId && Number(parentId) === Number(selfId)) {
      throw new DomainError('上级成员不能是自己', ERROR_CODES.BUDGET_DIMENSION_PARENT_INVALID);
    }

    const parent = await budgetDimensionRepository.findMemberById(
      tenantId,
      dimension.id,
      parentId,
      connection,
    );
    if (!parent) {
      throw new DomainError('上级成员不存在或不属于当前维度', ERROR_CODES.BUDGET_DIMENSION_PARENT_INVALID);
    }
    if (parent.parentId != null) {
      throw new DomainError('上级成员必须为顶级成员，层级最多两层', ERROR_CODES.BUDGET_DIMENSION_PARENT_INVALID);
    }
  }

  return {
    async listDimensions(tenantId, query = {}, userId = null) {
      const keyword = (query.keyword ?? '').trim();
      const items = await budgetDimensionRepository.listDimensions({ tenantId, keyword });

      const enriched = await Promise.all(
        items.map(async (item) => {
          const referencedCount = await budgetDimensionRepository.countReferencingSubItems(
            tenantId,
            item.code,
          );
          const referencedBy = referencedCount
            ? await budgetDimensionRepository.listReferencingSubItemNames(tenantId, item.code)
            : [];
          return { ...item, referencedCount, referencedBy };
        }),
      );

      const filtered = userId
        ? await fieldPermissionService.applyToItems(tenantId, userId, MENU_CODE, enriched)
        : enriched;

      return { items: filtered, total: filtered.length };
    },

    async createDimension(tenantId, payload, auditContext) {
      const code = payload.code.trim().toUpperCase();
      const name = payload.name.trim();

      const exists = await budgetDimensionRepository.findDimensionByCode(tenantId, code);
      if (exists) {
        throw new DomainError(`维度编码 ${code} 已存在`, ERROR_CODES.BUDGET_DIMENSION_CODE_DUPLICATE);
      }

      const newId = await withTransaction(async (connection) => {
        const lockedTenant = await tenantRepository.lockTenant(connection, tenantId);
        if (!lockedTenant) throw new DomainError('租户不存在', ERROR_CODES.TENANT_CONTEXT_MISSING);

        let id;
        try {
          id = await budgetDimensionRepository.createDimension(
            {
              tenantId,
              code,
              name,
              hasLevel: !!payload.hasLevel,
              note: payload.note?.trim() || null,
              sortOrder: payload.sortOrder ?? 0,
              createdBy: auditContext?.actorUserId ?? null,
            },
            connection,
          );
        } catch (error) {
          if (isDuplicateEntry(error)) {
            throw new DomainError(`维度编码 ${code} 已存在`, ERROR_CODES.BUDGET_DIMENSION_CODE_DUPLICATE);
          }
          throw error;
        }

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.DIMENSION,
          action: 'master.dimension.create',
          targetType: 'budget_dimension',
          targetId: id,
          result: AUDIT_RESULT.SUCCESS,
          after: { code, name, hasLevel: !!payload.hasLevel },
        });

        return id;
      });

      return budgetDimensionRepository.findDimensionById(tenantId, newId);
    },

    async listMembers(tenantId, dimensionId, query = {}, userId = null) {
      await requireDimension(tenantId, dimensionId);

      const page = Math.max(1, Number(query.page ?? 1));
      const pageSize = Math.min(100, Math.max(1, Number(query.pageSize ?? 20)));
      const keyword = (query.keyword ?? '').trim();
      const status = query.status && query.status !== 'all' ? query.status : null;

      const { items, total } = await budgetDimensionRepository.listMembers({
        tenantId,
        dimensionId,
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

    async createMember(tenantId, dimensionId, payload, auditContext) {
      const dimension = await requireDimension(tenantId, dimensionId);
      const memberCode = payload.memberCode.trim();
      const memberName = payload.memberName.trim();
      const parentId = payload.parentId ?? null;

      const duplicated = await budgetDimensionRepository.findMemberByCode(
        tenantId,
        dimensionId,
        memberCode,
      );
      if (duplicated) {
        throw new DomainError(
          `成员编码 ${memberCode} 在当前维度下已存在`,
          ERROR_CODES.BUDGET_DIMENSION_MEMBER_CODE_DUPLICATE,
        );
      }

      await assertParentValid(tenantId, dimension, parentId, null);

      const newId = await withTransaction(async (connection) => {
        let id;
        try {
          id = await budgetDimensionRepository.createMember(
            {
              tenantId,
              dimensionId,
              memberCode,
              memberName,
              parentId,
              status: payload.status ?? 'enabled',
              sortOrder: payload.sortOrder ?? 0,
              createdBy: auditContext?.actorUserId ?? null,
            },
            connection,
          );
        } catch (error) {
          if (isDuplicateEntry(error)) {
            throw new DomainError(
              `成员编码 ${memberCode} 在当前维度下已存在`,
              ERROR_CODES.BUDGET_DIMENSION_MEMBER_CODE_DUPLICATE,
            );
          }
          throw error;
        }

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.DIMENSION,
          action: 'master.dimension.member.create',
          targetType: 'budget_dimension_member',
          targetId: id,
          result: AUDIT_RESULT.SUCCESS,
          after: { dimensionCode: dimension.code, memberCode, memberName, parentId },
        });

        return id;
      });

      return budgetDimensionRepository.findMemberById(tenantId, dimensionId, newId);
    },

    async updateMember(tenantId, dimensionId, memberId, payload, auditContext) {
      const dimension = await requireDimension(tenantId, dimensionId);
      const before = await requireMember(tenantId, dimensionId, memberId);

      const nextName = payload.memberName !== undefined ? payload.memberName.trim() : before.memberName;
      const nextParentId = payload.parentId !== undefined ? payload.parentId : before.parentId;
      const nextStatus = payload.status !== undefined ? payload.status : before.status;
      const nextSortOrder = payload.sortOrder !== undefined ? payload.sortOrder : before.sortOrder;

      await assertParentValid(tenantId, dimension, nextParentId, memberId);

      await withTransaction(async (connection) => {
        await budgetDimensionRepository.updateMember(
          {
            tenantId,
            dimensionId,
            memberId,
            memberName: nextName,
            parentId: nextParentId,
            status: nextStatus,
            sortOrder: nextSortOrder,
            updatedBy: auditContext?.actorUserId ?? null,
          },
          connection,
        );

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.DIMENSION,
          action: 'master.dimension.member.update',
          targetType: 'budget_dimension_member',
          targetId: memberId,
          result: AUDIT_RESULT.SUCCESS,
          before: {
            memberName: before.memberName,
            parentId: before.parentId,
            status: before.status,
          },
          after: { memberName: nextName, parentId: nextParentId, status: nextStatus },
        });
      });

      return budgetDimensionRepository.findMemberById(tenantId, dimensionId, memberId);
    },

    async setMemberStatus(tenantId, dimensionId, memberId, status, auditContext) {
      await requireDimension(tenantId, dimensionId);
      const before = await requireMember(tenantId, dimensionId, memberId);

      if (before.status === status) return before;

      await withTransaction(async (connection) => {
        await budgetDimensionRepository.updateMemberStatus(
          { tenantId, dimensionId, memberId, status, updatedBy: auditContext?.actorUserId ?? null },
          connection,
        );

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.DIMENSION,
          action: 'master.dimension.member.status',
          targetType: 'budget_dimension_member',
          targetId: memberId,
          result: AUDIT_RESULT.SUCCESS,
          before: { status: before.status },
          after: { status },
        });
      });

      return budgetDimensionRepository.findMemberById(tenantId, dimensionId, memberId);
    },

    async removeMember(tenantId, dimensionId, memberId, auditContext) {
      const dimension = await requireDimension(tenantId, dimensionId);
      const before = await requireMember(tenantId, dimensionId, memberId);

      const referencedCount = await budgetDimensionRepository.countReferencingSubItems(
        tenantId,
        dimension.code,
      );
      if (referencedCount > 0) {
        const names = await budgetDimensionRepository.listReferencingSubItemNames(
          tenantId,
          dimension.code,
        );
        throw new DomainError(
          `「${dimension.name}」已被 ${referencedCount} 个子项引用（${names.join('、')}），成员不可删除，请改为停用`,
          ERROR_CODES.BUDGET_DIMENSION_REFERENCED_LOCKED,
        );
      }

      const childCount = await budgetDimensionRepository.countMemberChildren(tenantId, memberId);
      if (childCount > 0) {
        throw new DomainError(
          `成员「${before.memberName}」下存在 ${childCount} 个下级成员，请先处理下级`,
          ERROR_CODES.BUDGET_DIMENSION_MEMBER_HAS_CHILDREN,
        );
      }

      await withTransaction(async (connection) => {
        await budgetDimensionRepository.removeMember({ tenantId, dimensionId, memberId }, connection);

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.DIMENSION,
          action: 'master.dimension.member.delete',
          targetType: 'budget_dimension_member',
          targetId: memberId,
          result: AUDIT_RESULT.SUCCESS,
          before: {
            dimensionCode: dimension.code,
            memberCode: before.memberCode,
            memberName: before.memberName,
          },
        });
      });

      return { id: memberId };
    },
  };
}
