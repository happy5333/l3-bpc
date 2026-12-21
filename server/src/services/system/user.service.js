import { DomainError, ERROR_CODES } from '../../utils/errors.js';
import { AUDIT_MODULE, AUDIT_RESULT, ROLE_CODE } from '../../models/role-permission.constants.js';

function isDuplicateEntry(error) {
  return error && error.code === 'ER_DUP_ENTRY';
}

export function createSystemUserService({
  userRepository,
  userRoleRepository,
  roleRepository,
  organizationRepository,
  refreshTokenRepository,
  withTransaction,
  hashPassword,
  verifyPassword,
  auditService,
  lifecycleEventService,
}) {
  async function assertRoles(tenantId, roleIds) {
    const roles = await roleRepository.findByIds(tenantId, roleIds);

    if (roles.length !== new Set(roleIds).size) {
      throw new DomainError('存在无效的角色', ERROR_CODES.REFERENCE_INVALID);
    }

    const disabled = roles.find((role) => role.status !== 'enabled');
    if (disabled) {
      throw new DomainError(`角色「${disabled.name}」已停用，不能分配`, ERROR_CODES.REFERENCE_INVALID);
    }

    return roles;
  }

  async function assertOperatorIsSuperAdmin(tenantId, operatorUserId) {
    const roles = await roleRepository.listByUserId(tenantId, operatorUserId);
    const allowed = roles.some((role) => role.isBuiltIn && role.code === ROLE_CODE.SUPER_ADMIN);

    if (!allowed) {
      throw new DomainError('该操作仅超级管理员可执行', ERROR_CODES.OPERATOR_VERIFY_FAILED);
    }

    return roles;
  }

  async function assertOrganization(tenantId, organizationId) {
    if (organizationId === null || organizationId === undefined) return;

    const organization = await organizationRepository.findById(tenantId, organizationId);
    if (!organization) {
      throw new DomainError('所属组织不存在', ERROR_CODES.REFERENCE_INVALID);
    }
  }

  async function assertNotLastEnabledSuperAdmin(connection, tenantId, userId) {
    const targetRoles = await roleRepository.listByUserId(tenantId, userId, connection);
    const isSuperAdmin = targetRoles.some(
      (role) => role.isBuiltIn && role.code === ROLE_CODE.SUPER_ADMIN,
    );
    if (!isSuperAdmin) return;

    const remaining = await userRepository.countEnabledByRole(tenantId, ROLE_CODE.SUPER_ADMIN, connection);
    if (remaining <= 1) {
      throw new DomainError('至少保留一名启用的超级管理员', ERROR_CODES.LAST_SUPER_ADMIN_PROTECTED);
    }
  }

  async function attachRoles(tenantId, items, connection) {
    if (items.length === 0) return items;

    const rows = await userRoleRepository.findByUserIds(
      tenantId,
      items.map((item) => item.id),
      connection,
    );
    const byUser = new Map();

    for (const row of rows) {
      const list = byUser.get(row.userId) ?? [];
      list.push({ id: row.id, code: row.code, name: row.name, baseScope: row.baseScope });
      byUser.set(row.userId, list);
    }

    return items.map((item) => ({ ...item, roles: byUser.get(item.id) ?? [] }));
  }

  return {
    async list(tenantId, query) {
      const filters = {
        tenantId,
        keyword: query.keyword,
        status: query.status,
        roleId: query.roleId,
        page: query.page,
        pageSize: query.pageSize,
      };

      if (query.organizationId) {
        if (query.includeSubtree === false) {
          filters.organizationId = query.organizationId;
        } else {
          const organization = await organizationRepository.findById(tenantId, query.organizationId);

          if (!organization) {
            return { items: [], total: 0, page: query.page, pageSize: query.pageSize };
          }

          filters.organizationPath = organization.path;
        }
      }

      const [items, total] = await Promise.all([
        userRepository.list(filters),
        userRepository.count(filters),
      ]);

      return {
        items: await attachRoles(tenantId, items),
        total,
        page: query.page,
        pageSize: query.pageSize,
      };
    },

    async detail(tenantId, userId) {
      const user = await userRepository.findInTenant(tenantId, userId);
      if (!user) throw new DomainError('用户不存在', ERROR_CODES.NOT_FOUND);

      const [enriched] = await attachRoles(tenantId, [user]);
      return enriched;
    },

    async create(tenantId, payload, auditContext) {
      const email = payload.email.trim().toLowerCase();
      await assertRoles(tenantId, payload.roleIds);
      await assertOrganization(tenantId, payload.organizationId);

      const passwordHash = await hashPassword(payload.password);

      const userId = await withTransaction(async (connection) => {
        let newUserId;

        try {
          newUserId = await userRepository.createSystemUser(
            {
              tenantId,
              email,
              passwordHash,
              displayName: payload.displayName.trim(),
              organizationId: payload.organizationId ?? null,
              status: payload.status,
            },
            connection,
          );
        } catch (error) {
          if (isDuplicateEntry(error)) {
            throw new DomainError('邮箱已被注册', ERROR_CODES.EMAIL_EXISTS);
          }
          throw error;
        }

        await userRoleRepository.replaceForUser(connection, tenantId, newUserId, payload.roleIds);
        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.USER,
          action: 'user.create',
          targetType: 'user',
          targetId: newUserId,
          result: AUDIT_RESULT.SUCCESS,
          after: { email, displayName: payload.displayName.trim(), roleIds: payload.roleIds },
        });

        return newUserId;
      });

      lifecycleEventService.publish('user.created', { tenantId, userId });
      return this.detail(tenantId, userId);
    },

    async update(tenantId, userId, payload, auditContext) {
      const before = await this.detail(tenantId, userId);

      const nextDisplayName =
        payload.displayName !== undefined ? payload.displayName.trim() : before.displayName;
      const nextOrganizationId =
        payload.organizationId !== undefined ? payload.organizationId : before.organizationId;
      const nextStatus = payload.status !== undefined ? payload.status : before.status;

      if (payload.organizationId !== undefined) {
        await assertOrganization(tenantId, payload.organizationId);
      }

      await withTransaction(async (connection) => {
        const locked = await userRepository.lockInTenant(tenantId, userId, connection);
        if (!locked) throw new DomainError('用户不存在', ERROR_CODES.NOT_FOUND);

        if (before.status === 'enabled' && nextStatus === 'disabled') {
          if (userId === auditContext.actorUserId) {
            throw new DomainError('不能停用当前登录账号', ERROR_CODES.SELF_DISABLE_FORBIDDEN);
          }
          await assertNotLastEnabledSuperAdmin(connection, tenantId, userId);
        }

        await userRepository.updateProfile(
          {
            tenantId,
            id: userId,
            displayName: nextDisplayName,
            organizationId: nextOrganizationId,
            status: nextStatus,
          },
          connection,
        );

        if (before.status === 'enabled' && nextStatus === 'disabled') {
          await refreshTokenRepository.revokeAllByUserId(userId, connection);
        }

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.USER,
          action: 'user.update',
          targetType: 'user',
          targetId: userId,
          result: AUDIT_RESULT.SUCCESS,
          before: {
            displayName: before.displayName,
            organizationId: before.organizationId,
            status: before.status,
          },
          after: {
            displayName: nextDisplayName,
            organizationId: nextOrganizationId ?? null,
            status: nextStatus,
          },
        });
      });

      if (before.status === 'enabled' && nextStatus === 'disabled') {
        lifecycleEventService.publish('user.disabled', { tenantId, userId });
      }

      return this.detail(tenantId, userId);
    },

    async setStatus(tenantId, userId, status, auditContext) {
      const before = await this.detail(tenantId, userId);

      if (before.status === status) return before;

      await withTransaction(async (connection) => {
        const locked = await userRepository.lockInTenant(tenantId, userId, connection);
        if (!locked) throw new DomainError('用户不存在', ERROR_CODES.NOT_FOUND);

        if (status === 'disabled') {
          if (userId === auditContext.actorUserId) {
            throw new DomainError('不能停用当前登录账号', ERROR_CODES.SELF_DISABLE_FORBIDDEN);
          }
          await assertNotLastEnabledSuperAdmin(connection, tenantId, userId);
        }

        await userRepository.updateProfile(
          {
            tenantId,
            id: userId,
            displayName: before.displayName,
            organizationId: before.organizationId,
            status,
          },
          connection,
        );

        if (status === 'disabled') {
          await refreshTokenRepository.revokeAllByUserId(userId, connection);
        }

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.USER,
          action: 'user.status',
          targetType: 'user',
          targetId: userId,
          result: AUDIT_RESULT.SUCCESS,
          before: { status: before.status },
          after: { status },
        });
      });

      if (status === 'disabled') {
        lifecycleEventService.publish('user.disabled', { tenantId, userId });
      }

      return this.detail(tenantId, userId);
    },

    async assignRoles(tenantId, userId, roleIds, auditContext) {
      const before = await this.detail(tenantId, userId);

      const roles = await assertRoles(tenantId, roleIds);

      await withTransaction(async (connection) => {
        const locked = await userRepository.lockInTenant(tenantId, userId, connection);
        if (!locked) throw new DomainError('用户不存在', ERROR_CODES.NOT_FOUND);

        const assignsSuperAdmin = roles.some(
          (role) => role.isBuiltIn && role.code === ROLE_CODE.SUPER_ADMIN,
        );
        if (assignsSuperAdmin) {
          await assertOperatorIsSuperAdmin(tenantId, auditContext.actorUserId);
        }

        const hadSuperAdmin = before.roles.some(
          (role) => role.isBuiltIn && role.code === ROLE_CODE.SUPER_ADMIN,
        );
        const keepsSuperAdmin = assignsSuperAdmin;

        if (hadSuperAdmin && !keepsSuperAdmin) {
          await assertNotLastEnabledSuperAdmin(connection, tenantId, userId);
        }

        await userRoleRepository.replaceForUser(connection, tenantId, userId, roleIds);
        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.USER,
          action: 'user.roles',
          targetType: 'user',
          targetId: userId,
          result: AUDIT_RESULT.SUCCESS,
          before: { roleIds: before.roles.map((role) => role.id) },
          after: { roleIds },
        });
      });

      lifecycleEventService.publish('user.roles.changed', { tenantId, userId });

      return this.detail(tenantId, userId);
    },

    async resetPassword(tenantId, userId, payload, auditContext) {
      const before = await this.detail(tenantId, userId);

      const isTargetSuperAdmin = before.roles.some(
        (role) => role.isBuiltIn && role.code === ROLE_CODE.SUPER_ADMIN,
      );
      if (isTargetSuperAdmin) {
        await assertOperatorIsSuperAdmin(tenantId, auditContext.actorUserId);
      }

      // 重置密码属于敏感操作，必须再次校验操作人本人密码
      const operator = await userRepository.findAuthAccountById(auditContext.actorUserId);
      const operatorVerified =
        operator && operator.status === 'enabled'
          ? await verifyPassword(payload.operatorPassword, operator.passwordHash)
          : false;

      if (!operatorVerified) {
        throw new DomainError('操作人密码校验失败', ERROR_CODES.OPERATOR_VERIFY_FAILED);
      }

      const passwordHash = await hashPassword(payload.password);

      await withTransaction(async (connection) => {
        await userRepository.updatePasswordHash({ tenantId, id: userId, passwordHash }, connection);
        await refreshTokenRepository.revokeAllByUserId(userId, connection);
        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.USER,
          action: 'user.password.reset',
          targetType: 'user',
          targetId: userId,
          result: AUDIT_RESULT.SUCCESS,
          before: { passwordUpdated: false },
          after: { passwordUpdated: true },
        });
      });
    },
  };
}
