import { DomainError, ERROR_CODES } from '../../utils/errors.js';
import {
  AUDIT_MODULE,
  AUDIT_RESULT,
  CYCLE_STATUS_TRANSITIONS,
} from '../../models/role-permission.constants.js';

function isDuplicateEntry(error) {
  return error && error.code === 'ER_DUP_ENTRY';
}

export function createBudgetCycleService({
  budgetCycleRepository,
  tenantRepository,
  withTransaction,
  auditService,
}) {
  async function detail(tenantId, cycleId) {
    const cycle = await budgetCycleRepository.findById(tenantId, cycleId);
    if (!cycle) throw new DomainError('预算周期不存在', ERROR_CODES.NOT_FOUND);
    return cycle;
  }

  async function assertNoOverlap(connection, tenantId, startDate, endDate, excludeId) {
    const overlap = await budgetCycleRepository.findOverlapping(
      tenantId,
      startDate,
      endDate,
      excludeId,
      connection,
    );

    if (overlap) {
      throw new DomainError(
        `与周期「${overlap.name}」的日期区间重叠`,
        ERROR_CODES.CYCLE_PERIOD_OVERLAP,
      );
    }
  }

  return {
    async list(tenantId, query) {
      const items = await budgetCycleRepository.list({ tenantId, ...query });
      return { items, total: items.length };
    },

    async options(tenantId) {
      return { items: await budgetCycleRepository.listOptions(tenantId) };
    },

    async create(tenantId, payload, auditContext) {
      const cycleId = await withTransaction(async (connection) => {
        const lockedTenant = await tenantRepository.lockTenant(connection, tenantId);
        if (!lockedTenant) throw new DomainError('租户不存在', ERROR_CODES.TENANT_CONTEXT_MISSING);

        await assertNoOverlap(connection, tenantId, payload.startDate, payload.endDate, null);

        let newId;

        try {
          newId = await budgetCycleRepository.create(
            {
              tenantId,
              code: payload.code.trim(),
              name: payload.name.trim(),
              startDate: payload.startDate,
              endDate: payload.endDate,
              status: 'draft',
              isCurrent: false,
            },
            connection,
          );
        } catch (error) {
          if (isDuplicateEntry(error)) {
            throw new DomainError('周期编码已存在', ERROR_CODES.CYCLE_CODE_EXISTS);
          }
          throw error;
        }

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.CYCLE,
          action: 'cycle.create',
          targetType: 'budget-cycle',
          targetId: newId,
          result: AUDIT_RESULT.SUCCESS,
          after: {
            code: payload.code.trim(),
            name: payload.name.trim(),
            startDate: payload.startDate,
            endDate: payload.endDate,
          },
        });

        return newId;
      });

      return detail(tenantId, cycleId);
    },

    async update(tenantId, cycleId, payload, auditContext) {
      const before = await detail(tenantId, cycleId);

      if (before.status !== 'draft') {
        throw new DomainError('仅草稿状态的周期可编辑', ERROR_CODES.CYCLE_STATE_INVALID);
      }

      await withTransaction(async (connection) => {
        const lockedTenant = await tenantRepository.lockTenant(connection, tenantId);
        if (!lockedTenant) throw new DomainError('租户不存在', ERROR_CODES.TENANT_CONTEXT_MISSING);

        const lockedCycle = await budgetCycleRepository.findForUpdate(tenantId, cycleId, connection);
        if (!lockedCycle) throw new DomainError('预算周期不存在', ERROR_CODES.NOT_FOUND);

        await assertNoOverlap(connection, tenantId, payload.startDate, payload.endDate, cycleId);

        await budgetCycleRepository.update(
          {
            tenantId,
            cycleId,
            name: payload.name.trim(),
            startDate: payload.startDate,
            endDate: payload.endDate,
          },
          connection,
        );

        if (payload.code && payload.code.trim() !== before.code) {
          try {
            await budgetCycleRepository.updateCode(
              { tenantId, cycleId, code: payload.code.trim() },
              connection,
            );
          } catch (error) {
            if (isDuplicateEntry(error)) {
              throw new DomainError('周期编码已存在', ERROR_CODES.CYCLE_CODE_EXISTS);
            }
            throw error;
          }
        }

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.CYCLE,
          action: 'cycle.update',
          targetType: 'budget-cycle',
          targetId: cycleId,
          result: AUDIT_RESULT.SUCCESS,
          before: { name: before.name, startDate: before.startDate, endDate: before.endDate },
          after: {
            name: payload.name.trim(),
            startDate: payload.startDate,
            endDate: payload.endDate,
            code: payload.code?.trim(),
          },
        });
      });

      return detail(tenantId, cycleId);
    },

    async setStatus(tenantId, cycleId, status, auditContext) {
      const before = await detail(tenantId, cycleId);

      const allowed = CYCLE_STATUS_TRANSITIONS[before.status] ?? [];
      if (!allowed.includes(status)) {
        throw new DomainError(
          `周期状态不能从 ${before.status} 变更为 ${status}`,
          ERROR_CODES.CYCLE_STATE_INVALID,
        );
      }

      if (status === 'closed' && before.isCurrent) {
        throw new DomainError('当前周期不能直接关闭，请先切换当前周期', ERROR_CODES.CURRENT_CYCLE_CANNOT_CLOSE);
      }

      await withTransaction(async (connection) => {
        const lockedCycle = await budgetCycleRepository.findForUpdate(tenantId, cycleId, connection);
        if (!lockedCycle) throw new DomainError('预算周期不存在', ERROR_CODES.NOT_FOUND);

        await budgetCycleRepository.updateStatus({ tenantId, cycleId, status }, connection);

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.CYCLE,
          action: 'cycle.status',
          targetType: 'budget-cycle',
          targetId: cycleId,
          result: AUDIT_RESULT.SUCCESS,
          before: { status: before.status },
          after: { status },
        });
      });

      return detail(tenantId, cycleId);
    },

    async setCurrent(tenantId, cycleId, isCurrent, auditContext) {
      const before = await detail(tenantId, cycleId);

      if (isCurrent && before.status !== 'open') {
        throw new DomainError('只有进行中的周期可以设为当前周期', ERROR_CODES.CYCLE_STATE_INVALID);
      }

      await withTransaction(async (connection) => {
        const lockedTenant = await tenantRepository.lockTenant(connection, tenantId);
        if (!lockedTenant) throw new DomainError('租户不存在', ERROR_CODES.TENANT_CONTEXT_MISSING);

        const lockedCycle = await budgetCycleRepository.findForUpdate(tenantId, cycleId, connection);
        if (!lockedCycle) throw new DomainError('预算周期不存在', ERROR_CODES.NOT_FOUND);

        if (isCurrent) {
          await budgetCycleRepository.clearCurrentFlag(tenantId, cycleId, connection);
        }

        await budgetCycleRepository.setCurrent({ tenantId, cycleId, isCurrent }, connection);

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.CYCLE,
          action: 'cycle.set-current',
          targetType: 'budget-cycle',
          targetId: cycleId,
          result: AUDIT_RESULT.SUCCESS,
          before: { isCurrent: before.isCurrent },
          after: { isCurrent },
        });
      });

      return detail(tenantId, cycleId);
    },

    async remove(tenantId, cycleId, auditContext) {
      const before = await detail(tenantId, cycleId);

      if (before.status !== 'draft') {
        throw new DomainError('仅草稿状态的周期可删除', ERROR_CODES.CYCLE_STATE_INVALID);
      }

      await withTransaction(async (connection) => {
        const lockedCycle = await budgetCycleRepository.findForUpdate(tenantId, cycleId, connection);
        if (!lockedCycle) throw new DomainError('预算周期不存在', ERROR_CODES.NOT_FOUND);

        await budgetCycleRepository.remove({ tenantId, cycleId }, connection);
        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.CYCLE,
          action: 'cycle.delete',
          targetType: 'budget-cycle',
          targetId: cycleId,
          result: AUDIT_RESULT.SUCCESS,
          before: { code: before.code, name: before.name },
        });
      });
    },
  };
}
