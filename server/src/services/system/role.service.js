import { DomainError, ERROR_CODES } from '../../utils/errors.js';
import {
  AUDIT_MODULE,
  AUDIT_RESULT,
  RESERVED_ROLE_CODES,
  ROLE_CODE,
} from '../../models/role-permission.constants.js';

function isDuplicateEntry(error) {
  return error && error.code === 'ER_DUP_ENTRY';
}

export function createSystemRoleService({
  roleRepository,
  userRoleRepository,
  roleActionPermissionRepository,
  roleFieldPermissionRepository,
  roleDimensionRuleRepository,
  withTransaction,
  auditService,
  lifecycleEventService,
}) {
  function assertNotReservedCode(code) {
    // 编码允许大写后，保留码判定需忽略大小写，避免用 SUPER_ADMIN 绕过内置码约束
    if (RESERVED_ROLE_CODES.includes(code.toLowerCase())) {
      throw new DomainError('该编码为内置角色保留码', ERROR_CODES.RESERVED_ROLE_CODE);
    }
  }

  return {
    async list(tenantId, query) {
      const [items, total] = await Promise.all([
        roleRepository.list({ tenantId, ...query }),
        roleRepository.count({ tenantId, ...query }),
      ]);

      return { items, total, page: query.page, pageSize: query.pageSize };
    },

    async detail(tenantId, roleId) {
      const role = await roleRepository.findById(tenantId, roleId);
      if (!role) throw new DomainError('角色不存在', ERROR_CODES.NOT_FOUND);
      return role;
    },

    async create(tenantId, payload, auditContext) {
      const code = payload.code.trim();
      assertNotReservedCode(code);

      const roleId = await withTransaction(async (connection) => {
        let newRoleId;

        try {
          newRoleId = await roleRepository.create(
            {
              tenantId,
              code,
              name: payload.name.trim(),
              description: payload.description?.trim() ?? '',
              baseScope: 'self',
              defaultDimensionPolicy: 'include',
            },
            connection,
          );
        } catch (error) {
          if (isDuplicateEntry(error)) {
            throw new DomainError('角色编码已存在', ERROR_CODES.ROLE_CODE_EXISTS);
          }
          throw error;
        }

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.ROLE,
          action: 'role.create',
          targetType: 'role',
          targetId: newRoleId,
          result: AUDIT_RESULT.SUCCESS,
          after: { code, name: payload.name.trim() },
        });

        return newRoleId;
      });

      return this.detail(tenantId, roleId);
    },

    // 基础信息接口只允许改名称与描述：base_scope 与默认策略归 L3-BPC-SPEC-005 整体保存接口所有
    async update(tenantId, roleId, payload, auditContext) {
      const before = await this.detail(tenantId, roleId);

      const nextName = payload.name !== undefined ? payload.name.trim() : before.name;
      const nextDescription =
        payload.description !== undefined ? payload.description.trim() : before.description;

      await withTransaction(async (connection) => {
        await roleRepository.updateInfo(
          {
            tenantId,
            roleId,
            name: nextName,
            description: nextDescription,
          },
          connection,
        );

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.ROLE,
          action: 'role.update',
          targetType: 'role',
          targetId: roleId,
          result: AUDIT_RESULT.SUCCESS,
          before: { name: before.name, description: before.description },
          after: { name: nextName, description: nextDescription },
        });
      });

      return this.detail(tenantId, roleId);
    },

    async setStatus(tenantId, roleId, status, auditContext) {
      const before = await this.detail(tenantId, roleId);

      if (before.isBuiltIn && before.code === ROLE_CODE.SUPER_ADMIN) {
        throw new DomainError('超级管理员角色不可停用', ERROR_CODES.SUPER_ADMIN_ROLE_PROTECTED);
      }

      if (before.status === status) return before;

      await withTransaction(async (connection) => {
        await roleRepository.updateStatus({ tenantId, roleId, status }, connection);
        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.ROLE,
          action: 'role.status',
          targetType: 'role',
          targetId: roleId,
          result: AUDIT_RESULT.SUCCESS,
          before: { status: before.status },
          after: { status },
        });
      });

      if (status === 'disabled') {
        lifecycleEventService.publish('role.disabled', { tenantId, roleId });
      }

      return this.detail(tenantId, roleId);
    },

    async remove(tenantId, roleId, auditContext) {
      const before = await this.detail(tenantId, roleId);

      if (before.isBuiltIn) {
        throw new DomainError('内置角色不可删除', ERROR_CODES.BUILTIN_ROLE_PROTECTED);
      }

      const assigned = await userRoleRepository.countByRoleId(tenantId, roleId);
      if (assigned > 0) {
        throw new DomainError('该角色仍分配给用户，无法删除', ERROR_CODES.ROLE_IN_USE);
      }

      // 角色删除时一并清理三类授权数据，避免孤儿记录
      await withTransaction(async (connection) => {
        await roleActionPermissionRepository.replaceAll(connection, tenantId, roleId, []);
        await roleFieldPermissionRepository.replaceAll(connection, tenantId, roleId, []);
        await roleDimensionRuleRepository.replaceAll(connection, tenantId, roleId, []);
        await roleRepository.remove({ tenantId, roleId }, connection);
        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.ROLE,
          action: 'role.delete',
          targetType: 'role',
          targetId: roleId,
          result: AUDIT_RESULT.SUCCESS,
          before: { code: before.code, name: before.name },
        });
      });
    },
  };
}
