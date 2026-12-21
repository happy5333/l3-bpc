import { DomainError, ERROR_CODES } from '../../utils/errors.js';
import {
  AUDIT_MODULE,
  AUDIT_RESULT,
  MAX_ORGANIZATION_DEPTH,
} from '../../models/role-permission.constants.js';

function isDuplicateEntry(error) {
  return error && error.code === 'ER_DUP_ENTRY';
}

function buildTree(nodes) {
  const byId = new Map(nodes.map((node) => [node.id, { ...node, children: [] }]));
  const roots = [];

  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId)) {
      byId.get(node.parentId).children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

export function createSystemOrganizationService({
  organizationRepository,
  userRepository,
  tenantRepository,
  withTransaction,
  auditService,
}) {
  async function assertLeader(tenantId, leaderUserId) {
    if (leaderUserId === null || leaderUserId === undefined) return;

    const user = await userRepository.findInTenant(tenantId, leaderUserId);
    if (!user || user.status !== 'enabled') {
      throw new DomainError('负责人必须是启用的用户', ERROR_CODES.REFERENCE_INVALID);
    }
  }

  async function detail(tenantId, organizationId) {
    const organization = await organizationRepository.findById(tenantId, organizationId);
    if (!organization) throw new DomainError('组织不存在', ERROR_CODES.NOT_FOUND);
    return organization;
  }

  return {
    // L3-BPC-SPEC-004 §6.4：关键字命中时返回命中节点及其祖先链，并标记 matched
    async tree(tenantId, query = {}) {
      const nodes = await organizationRepository.listAll(tenantId);
      const keyword = (query.keyword ?? '').trim().toLowerCase();

      if (!keyword) {
        return { items: buildTree(nodes), total: nodes.length };
      }

      const byId = new Map(nodes.map((node) => [node.id, node]));
      const visible = new Set();

      for (const node of nodes) {
        const hit =
          node.name.toLowerCase().includes(keyword) || node.code.toLowerCase().includes(keyword);

        if (!hit) continue;

        let current = node;
        while (current) {
          visible.add(current.id);
          current = current.parentId ? byId.get(current.parentId) : null;
        }
      }

      const filtered = nodes
        .filter((node) => visible.has(node.id))
        .map((node) => ({
          ...node,
          matched:
            node.name.toLowerCase().includes(keyword) || node.code.toLowerCase().includes(keyword),
        }));

      return { items: buildTree(filtered), total: filtered.length };
    },

    async create(tenantId, payload, auditContext) {
      const parent = payload.parentId
        ? await organizationRepository.findById(tenantId, payload.parentId)
        : null;

      if (payload.parentId && !parent) {
        throw new DomainError('上级组织不存在', ERROR_CODES.REFERENCE_INVALID);
      }

      const level = parent ? parent.level + 1 : 1;

      if (level > MAX_ORGANIZATION_DEPTH) {
        throw new DomainError(`组织层级不能超过 ${MAX_ORGANIZATION_DEPTH} 层`, ERROR_CODES.ORG_DEPTH_EXCEEDED);
      }

      if (!parent && payload.type !== 'company') {
        throw new DomainError('根节点必须是公司类型', ERROR_CODES.INVALID_PARAM);
      }

      await assertLeader(tenantId, payload.leaderUserId);

      const parentPath = parent ? parent.path : '/';

      const organizationId = await withTransaction(async (connection) => {
        const lockedTenant = await tenantRepository.lockTenant(connection, tenantId);
        if (!lockedTenant) throw new DomainError('租户不存在', ERROR_CODES.TENANT_CONTEXT_MISSING);

        let newId;

        try {
          newId = await organizationRepository.create(
            {
              tenantId,
              parentId: payload.parentId ?? null,
              code: payload.code.trim(),
              name: payload.name.trim(),
              type: payload.type,
              leaderUserId: payload.leaderUserId ?? null,
              sortOrder: payload.sortOrder,
              level,
              path: parentPath,
            },
            connection,
          );
        } catch (error) {
          if (isDuplicateEntry(error)) {
            throw new DomainError('组织编码已存在', ERROR_CODES.ORG_CODE_EXISTS);
          }
          throw error;
        }

        await organizationRepository.setPath(connection, tenantId, newId, `${parentPath}${newId}/`);

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.ORG,
          action: 'org.create',
          targetType: 'organization',
          targetId: newId,
          result: AUDIT_RESULT.SUCCESS,
          after: { code: payload.code.trim(), name: payload.name.trim(), level },
        });

        return newId;
      });

      return detail(tenantId, organizationId);
    },

    async update(tenantId, organizationId, payload, auditContext) {
      const before = await detail(tenantId, organizationId);

      const nextName = payload.name !== undefined ? payload.name.trim() : before.name;
      const nextLeaderUserId =
        payload.leaderUserId !== undefined ? payload.leaderUserId : before.leaderUserId;
      const nextSortOrder = payload.sortOrder !== undefined ? payload.sortOrder : before.sortOrder;

      if (payload.leaderUserId !== undefined) {
        await assertLeader(tenantId, payload.leaderUserId);
      }

      await withTransaction(async (connection) => {
        await organizationRepository.updateInfo(
          {
            tenantId,
            organizationId,
            name: nextName,
            type: before.type,
            leaderUserId: nextLeaderUserId,
            sortOrder: nextSortOrder,
          },
          connection,
        );

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.ORG,
          action: 'org.update',
          targetType: 'organization',
          targetId: organizationId,
          result: AUDIT_RESULT.SUCCESS,
          before: {
            name: before.name,
            leaderUserId: before.leaderUserId,
            sortOrder: before.sortOrder,
          },
          after: {
            name: nextName,
            leaderUserId: nextLeaderUserId ?? null,
            sortOrder: nextSortOrder,
          },
        });
      });

      return detail(tenantId, organizationId);
    },

    async move(tenantId, organizationId, parentId, auditContext) {
      const organizationIdNum = Number(organizationId);

      if (parentId === organizationIdNum) {
        throw new DomainError('不能移动到自身之下', ERROR_CODES.ORG_MOVE_INVALID);
      }

      await withTransaction(async (connection) => {
        const lockedTenant = await tenantRepository.lockTenant(connection, tenantId);
        if (!lockedTenant) throw new DomainError('租户不存在', ERROR_CODES.TENANT_CONTEXT_MISSING);

        const current = await organizationRepository.findForUpdate(tenantId, organizationIdNum, connection);
        if (!current) throw new DomainError('组织不存在', ERROR_CODES.NOT_FOUND);

        const parent = parentId
          ? await organizationRepository.findForUpdate(tenantId, parentId, connection)
          : null;

        if (parentId && !parent) {
          throw new DomainError('目标上级组织不存在', ERROR_CODES.REFERENCE_INVALID);
        }

        if (parent && parent.path.startsWith(current.path)) {
          throw new DomainError('不能移动到自己的下级节点', ERROR_CODES.ORG_MOVE_INVALID);
        }

        const newLevel = parent ? parent.level + 1 : 1;
        const newPrefix = parent ? `${parent.path}${organizationIdNum}/` : `/${organizationIdNum}/`;
        const levelDelta = newLevel - current.level;

        const allOrgs = await organizationRepository.listAll(tenantId, connection);
        const subtree = allOrgs.filter((node) => node.path.startsWith(current.path));

        const maxSubtreeLevel = subtree.reduce((max, node) => Math.max(max, node.level), current.level);
        if (maxSubtreeLevel + levelDelta > MAX_ORGANIZATION_DEPTH) {
          throw new DomainError(`组织层级不能超过 ${MAX_ORGANIZATION_DEPTH} 层`, ERROR_CODES.ORG_DEPTH_EXCEEDED);
        }

        const updates = subtree.map((node) => ({
          id: node.id,
          path: `${newPrefix}${node.path.slice(current.path.length)}`,
          level: node.level + levelDelta,
        }));

        await organizationRepository.rewriteSubtreePaths(connection, tenantId, updates);
        await connection.execute(
          'UPDATE organizations SET parent_id = ? WHERE tenant_id = ? AND id = ?',
          [parentId ?? null, tenantId, organizationIdNum],
        );

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.ORG,
          action: 'org.move',
          targetType: 'organization',
          targetId: organizationIdNum,
          result: AUDIT_RESULT.SUCCESS,
          before: { parentId: current.parentId, path: current.path, level: current.level },
          after: { parentId: parentId ?? null, path: newPrefix, level: newLevel },
        });
      });

      return detail(tenantId, organizationIdNum);
    },

    async setStatus(tenantId, organizationId, status, auditContext) {
      const before = await detail(tenantId, organizationId);

      if (before.status === status) return before;

      if (status === 'disabled') {
        const [children, members] = await Promise.all([
          organizationRepository.countChildren(tenantId, organizationId),
          organizationRepository.countMembers(tenantId, organizationId),
        ]);

        if (children > 0) {
          throw new DomainError('存在下级组织，不能停用', ERROR_CODES.ORG_HAS_CHILDREN);
        }

        if (members > 0) {
          throw new DomainError('组织下仍有成员，不能停用', ERROR_CODES.ORG_HAS_MEMBERS);
        }
      }

      await withTransaction(async (connection) => {
        await organizationRepository.updateStatus({ tenantId, organizationId, status }, connection);
        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.ORG,
          action: 'org.status',
          targetType: 'organization',
          targetId: organizationId,
          result: AUDIT_RESULT.SUCCESS,
          before: { status: before.status },
          after: { status },
        });
      });

      return detail(tenantId, organizationId);
    },

    async remove(tenantId, organizationId, auditContext) {
      const before = await detail(tenantId, organizationId);

      const [children, members] = await Promise.all([
        organizationRepository.countChildren(tenantId, organizationId),
        organizationRepository.countMembers(tenantId, organizationId),
      ]);

      if (children > 0) {
        throw new DomainError('存在下级组织，不能删除', ERROR_CODES.ORG_HAS_CHILDREN);
      }

      if (members > 0) {
        throw new DomainError('组织下仍有成员，不能删除', ERROR_CODES.ORG_HAS_MEMBERS);
      }

      await withTransaction(async (connection) => {
        await organizationRepository.remove({ tenantId, organizationId }, connection);
        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.ORG,
          action: 'org.delete',
          targetType: 'organization',
          targetId: organizationId,
          result: AUDIT_RESULT.SUCCESS,
          before: { code: before.code, name: before.name },
        });
      });
    },
  };
}
