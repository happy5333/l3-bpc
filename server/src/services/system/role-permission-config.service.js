import { DomainError, ERROR_CODES } from '../../utils/errors.js';
import {
  AUDIT_MODULE,
  AUDIT_RESULT,
  ROLE_CODE,
  SUPER_ADMIN_FIELD_GRANT,
} from '../../models/role-permission.constants.js';
import {
  diffDimensionRules,
  diffFieldGrants,
  diffStringSets,
} from '../../utils/role-config-diff.js';

const SELECTION_MODES = ['explicit', 'all', 'all_except'];

function toIso(value) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function fieldRefKey(grant) {
  return `${grant.menuCode}.${grant.fieldCode}`;
}

function sortFieldGrants(grants) {
  return [...grants].sort((a, b) => fieldRefKey(a).localeCompare(fieldRefKey(b)));
}

function sortDimensions(dimensions) {
  return [...dimensions].sort((a, b) => a.dimensionCode.localeCompare(b.dimensionCode));
}

export function createRolePermissionConfigService({
  roleRepository,
  permissionCatalogRepository,
  roleActionPermissionRepository,
  roleFieldPermissionRepository,
  dimensionRepository,
  roleDimensionRuleRepository,
  tenantRepository,
  withTransaction,
  auditService,
}) {
  function isSuperAdmin(role) {
    return role.isBuiltIn && role.code === ROLE_CODE.SUPER_ADMIN;
  }

  async function loadRoleOrThrow(tenantId, roleId, connection) {
    const role = await roleRepository.findById(tenantId, roleId, connection);
    if (!role) throw new DomainError('角色不存在', ERROR_CODES.NOT_FOUND);
    return role;
  }

  // L3-BPC-SPEC-005 §7.3：读取目标角色的原始配置，停用引用单列到 disabledReferences
  async function buildConfig(tenantId, role) {
    const [actions, fields, actionIds, fieldGrants, rules] = await Promise.all([
      permissionCatalogRepository.listActions(tenantId),
      permissionCatalogRepository.listFields(tenantId),
      roleActionPermissionRepository.listActionIdsByRole(tenantId, role.id),
      roleFieldPermissionRepository.listByRole(tenantId, role.id),
      roleDimensionRuleRepository.listByRole(tenantId, role.id),
    ]);

    const roleDto = {
      id: String(role.id),
      name: role.name,
      code: role.code,
      isBuiltIn: role.isBuiltIn,
      status: role.status,
      readOnly: isSuperAdmin(role),
      baseScopeLocked: Boolean(role.isBuiltIn),
    };

    if (isSuperAdmin(role)) {
      const menuCodeById = new Map(
        (await permissionCatalogRepository.listMenus(tenantId)).map((menu) => [menu.id, menu.code]),
      );

      return {
        role: roleDto,
        version: role.configVersion,
        functionPermissions: actions
          .filter((action) => action.isEnabled)
          .map((action) => action.code)
          .sort(),
        fieldPermissions: sortFieldGrants(
          fields
            .filter((field) => field.isEnabled)
            .map((field) => ({
              menuCode: menuCodeById.get(field.menuId) ?? '',
              fieldCode: field.code,
              ...SUPER_ADMIN_FIELD_GRANT,
            })),
        ),
        dataScope: {
          baseScope: role.baseScope,
          defaultDimensionPolicy: role.defaultDimensionPolicy,
          dimensions: [],
        },
        disabledReferences: { functionCodes: [], fieldRefs: [], dimensionCodes: [], valueRefs: [] },
      };
    }

    const actionById = new Map(actions.map((action) => [action.id, action]));
    const functionPermissions = [];
    const disabledFunctionCodes = [];

    for (const actionId of actionIds) {
      const action = actionById.get(actionId);
      if (!action) continue;
      (action.isEnabled ? functionPermissions : disabledFunctionCodes).push(action.code);
    }

    const enabledFieldGrants = [];
    const disabledFieldRefs = [];

    for (const grant of fieldGrants) {
      const dto = {
        menuCode: grant.menuCode,
        fieldCode: grant.fieldCode,
        canView: grant.canView,
        canMask: grant.canMask,
        canEdit: grant.canEdit,
        canExport: grant.canExport,
      };

      if (grant.isEnabled) enabledFieldGrants.push(dto);
      else disabledFieldRefs.push({ menuCode: grant.menuCode, fieldCode: grant.fieldCode });
    }

    const dimensions = [];
    const disabledDimensionCodes = [];
    const disabledValueRefs = [];

    for (const rule of rules) {
      if (!rule.dimensionEnabled) {
        disabledDimensionCodes.push(rule.dimensionCode);
        continue;
      }

      const valueCodes = [];

      for (const value of rule.values) {
        if (value.isEnabled) valueCodes.push(value.code);
        else disabledValueRefs.push({ dimensionCode: rule.dimensionCode, valueCode: value.code });
      }

      dimensions.push({
        dimensionCode: rule.dimensionCode,
        operator: rule.operator,
        selection: {
          mode: rule.selectionMode,
          valueCodes: rule.selectionMode === 'all' ? [] : valueCodes.sort(),
        },
      });
    }

    return {
      role: roleDto,
      version: role.configVersion,
      functionPermissions: functionPermissions.sort(),
      fieldPermissions: sortFieldGrants(enabledFieldGrants),
      dataScope: {
        baseScope: role.baseScope,
        defaultDimensionPolicy: role.defaultDimensionPolicy,
        dimensions: sortDimensions(dimensions),
      },
      disabledReferences: {
        functionCodes: disabledFunctionCodes.sort(),
        fieldRefs: disabledFieldRefs,
        dimensionCodes: disabledDimensionCodes.sort(),
        valueRefs: disabledValueRefs,
      },
    };
  }

  function normalizeRequest(payload) {
    const functionPermissions = [...new Set(payload.functionPermissions)].sort();

    const fieldPermissions = sortFieldGrants(
      payload.fieldPermissions.map((grant) => ({
        menuCode: grant.menuCode,
        fieldCode: grant.fieldCode,
        canView: grant.canView,
        canMask: grant.canMask,
        canEdit: grant.canEdit,
        canExport: grant.canExport,
      })),
    );

    const dimensions = sortDimensions(
      payload.dataScope.dimensions.map((rule) => {
        const codes = [...new Set(rule.selection.valueCodes)].sort();
        const mode = rule.selection.mode === 'all_except' && codes.length === 0 ? 'all' : rule.selection.mode;

        return {
          dimensionCode: rule.dimensionCode,
          operator: rule.operator,
          selection: { mode, valueCodes: mode === 'all' ? [] : codes },
        };
      }),
    );

    return {
      functionPermissions,
      fieldPermissions,
      dataScope: {
        baseScope: payload.dataScope.baseScope,
        defaultDimensionPolicy: payload.dataScope.defaultDimensionPolicy,
        dimensions,
      },
    };
  }

  function isUnchanged(before, requested) {
    return (
      JSON.stringify(before.functionPermissions) === JSON.stringify(requested.functionPermissions) &&
      JSON.stringify(before.fieldPermissions) === JSON.stringify(requested.fieldPermissions) &&
      JSON.stringify(before.dataScope) === JSON.stringify(requested.dataScope)
    );
  }

  async function resolveActionIds(tenantId, requestedCodes, beforeDisabled, connection) {
    const catalog = await permissionCatalogRepository.listActions(tenantId, connection);
    const byCode = new Map(catalog.map((action) => [action.code, action]));
    const disabledBefore = new Set(beforeDisabled);

    const invalid = requestedCodes.filter((code) => {
      const action = byCode.get(code);
      if (!action) return true;
      return !action.isEnabled && !disabledBefore.has(code);
    });

    if (invalid.length > 0) {
      const error = new DomainError('权限目录项无效或已停用', ERROR_CODES.PERMISSION_RESOURCE_INVALID);
      error.details = invalid.map((code) => ({ code }));
      throw error;
    }

    const requestedSet = new Set(requestedCodes);
    const removed = beforeDisabled.filter((code) => !requestedSet.has(code));

    if (removed.length > 0) {
      const error = new DomainError('已停用的操作权限必须原样保留', ERROR_CODES.PERMISSION_RESOURCE_INVALID);
      error.details = removed.map((code) => ({ code }));
      throw error;
    }

    return requestedCodes.map((code) => byCode.get(code).id);
  }

  async function resolveFieldGrants(tenantId, requestedGrants, beforeDisabledRefs, connection) {
    const disabledBefore = new Set(beforeDisabledRefs.map(fieldRefKey));
    const requestedKeys = new Set(requestedGrants.map(fieldRefKey));

    for (const grant of requestedGrants) {
      if (!grant.canView && (grant.canMask || grant.canEdit || grant.canExport)) {
        throw new DomainError(
          `字段 ${fieldRefKey(grant)} 未授予查看权限时不能授予其他权限`,
          ERROR_CODES.PERMISSION_RESOURCE_INVALID,
        );
      }

      if (grant.canMask && grant.canEdit) {
        throw new DomainError(
          `字段 ${fieldRefKey(grant)} 的脱敏与编辑不能同时授予`,
          ERROR_CODES.PERMISSION_RESOURCE_INVALID,
        );
      }

      if (!grant.canView && !grant.canMask && !grant.canEdit && !grant.canExport) {
        throw new DomainError(
          `字段 ${fieldRefKey(grant)} 的四项能力不能全部为否`,
          ERROR_CODES.PERMISSION_RESOURCE_INVALID,
        );
      }
    }

    if (requestedGrants.length === 0) {
      if (disabledBefore.size > 0) {
        const error = new DomainError('已停用的字段授权必须原样保留', ERROR_CODES.PERMISSION_RESOURCE_INVALID);
        error.details = [...disabledBefore];
        throw error;
      }

      return [];
    }

    const resolved = await permissionCatalogRepository.findFieldIdsByRefs(
      tenantId,
      requestedGrants,
      connection,
    );
    const byRef = new Map(resolved.map((item) => [`${item.menuCode}.${item.code}`, item]));

    const invalid = requestedGrants.filter((grant) => {
      const field = byRef.get(fieldRefKey(grant));
      if (!field) return true;
      return !field.isEnabled && !disabledBefore.has(fieldRefKey(grant));
    });

    if (invalid.length > 0) {
      const error = new DomainError('字段目录项无效或已停用', ERROR_CODES.PERMISSION_RESOURCE_INVALID);
      error.details = invalid.map(fieldRefKey);
      throw error;
    }

    const removed = [...disabledBefore].filter((key) => !requestedKeys.has(key));

    if (removed.length > 0) {
      const error = new DomainError('已停用的字段授权必须原样保留', ERROR_CODES.PERMISSION_RESOURCE_INVALID);
      error.details = removed;
      throw error;
    }

    return requestedGrants.map((grant) => ({
      fieldId: byRef.get(fieldRefKey(grant)).id,
      canView: grant.canView,
      canMask: grant.canMask,
      canEdit: grant.canEdit,
      canExport: grant.canExport,
    }));
  }

  async function resolveDimensionRules(tenantId, requestedRules, before, connection) {
    const seen = new Set();
    const resolved = [];

    const beforeDisabledDimensions = new Map(
      before.disabledReferences.dimensionCodes.map((code) => [code, true]),
    );
    const beforeDisabledValues = new Set(
      before.disabledReferences.valueRefs.map((ref) => `${ref.dimensionCode}.${ref.valueCode}`),
    );

    for (const rule of requestedRules) {
      if (seen.has(rule.dimensionCode)) {
        throw new DomainError(`维度 ${rule.dimensionCode} 重复配置`, ERROR_CODES.DIMENSION_SELECTION_INVALID);
      }
      seen.add(rule.dimensionCode);

      const dimension = await dimensionRepository.findByCode(tenantId, rule.dimensionCode, connection);
      if (!dimension) {
        throw new DomainError('维度不存在或已停用', ERROR_CODES.DIMENSION_NOT_FOUND);
      }

      if (!SELECTION_MODES.includes(rule.selection.mode)) {
        throw new DomainError('维度选择表达式无效', ERROR_CODES.DIMENSION_SELECTION_INVALID);
      }

      if (rule.operator === 'exclude' && rule.selection.mode === 'all') {
        throw new DomainError('排除维度不能使用全选', ERROR_CODES.DIMENSION_SELECTION_INVALID);
      }

      const valueCodes = rule.selection.valueCodes;

      if (rule.selection.mode === 'all' && valueCodes.length > 0) {
        throw new DomainError('全选模式不能指定维度值', ERROR_CODES.DIMENSION_SELECTION_INVALID);
      }

      if (rule.selection.mode !== 'all' && valueCodes.length === 0) {
        throw new DomainError('维度至少需要选择一个有效值', ERROR_CODES.DIMENSION_SELECTION_INVALID);
      }

      if (!dimension.isEnabled) {
        if (!beforeDisabledDimensions.has(rule.dimensionCode)) {
          throw new DomainError('维度不存在或已停用', ERROR_CODES.DIMENSION_NOT_FOUND);
        }

        const previous = before.dataScope.dimensions.find(
          (item) => item.dimensionCode === rule.dimensionCode,
        );
        const sameAsBefore =
          previous &&
          previous.operator === rule.operator &&
          previous.selection.mode === rule.selection.mode &&
          JSON.stringify(previous.selection.valueCodes) === JSON.stringify(valueCodes);

        if (!sameAsBefore) {
          throw new DomainError('已停用的维度规则必须原样保留', ERROR_CODES.PERMISSION_RESOURCE_INVALID);
        }

        const storedRule = (await roleDimensionRuleRepository.listByRole(tenantId, before.role.id, connection)).find(
          (item) => item.dimensionCode === rule.dimensionCode,
        );

        resolved.push({
          dimensionId: dimension.id,
          operator: rule.operator,
          selectionMode: rule.selection.mode,
          valueIds: (storedRule?.values ?? []).map((value) => value.valueId),
        });
        continue;
      }

      let valueIds = [];

      if (valueCodes.length > 0) {
        const values = await dimensionRepository.findValuesByCodes(
          { tenantId, dimensionId: dimension.id, codes: valueCodes },
          connection,
        );
        const byCode = new Map(values.map((value) => [value.code, value]));

        for (const code of valueCodes) {
          const value = byCode.get(code);
          if (!value) {
            throw new DomainError(
              `维度 ${rule.dimensionCode} 存在无效的维度值`,
              ERROR_CODES.DIMENSION_SELECTION_INVALID,
            );
          }

          if (!value.isEnabled && !beforeDisabledValues.has(`${rule.dimensionCode}.${code}`)) {
            throw new DomainError(
              `维度 ${rule.dimensionCode} 存在已停用的维度值`,
              ERROR_CODES.DIMENSION_SELECTION_INVALID,
            );
          }
        }

        const requestedValueKeys = new Set(valueCodes.map((code) => `${rule.dimensionCode}.${code}`));
        const removedValues = [...beforeDisabledValues]
          .filter((key) => key.startsWith(`${rule.dimensionCode}.`))
          .filter((key) => !requestedValueKeys.has(key));

        if (removedValues.length > 0) {
          throw new DomainError(
            '已停用的维度值必须原样保留',
            ERROR_CODES.DIMENSION_SELECTION_INVALID,
          );
        }

        valueIds = valueCodes.map((code) => byCode.get(code).id);
      }

      resolved.push({
        dimensionId: dimension.id,
        operator: rule.operator,
        selectionMode: rule.selection.mode,
        valueIds,
      });
    }

    const removedDimensions = before.disabledReferences.dimensionCodes.filter(
      (code) => !seen.has(code),
    );

    if (removedDimensions.length > 0) {
      throw new DomainError('已停用的维度规则必须原样保留', ERROR_CODES.PERMISSION_RESOURCE_INVALID);
    }

    return resolved;
  }

  return {
    async get(tenantId, roleId) {
      const role = await loadRoleOrThrow(tenantId, roleId);
      return buildConfig(tenantId, role);
    },

    async save(tenantId, roleId, payload, auditContext) {
      const role = await loadRoleOrThrow(tenantId, roleId);

      if (isSuperAdmin(role)) {
        throw new DomainError('超级管理员权限配置不可修改', ERROR_CODES.ROLE_CONFIG_IMMUTABLE);
      }

      if (role.isBuiltIn && payload.dataScope.baseScope !== role.baseScope) {
        throw new DomainError('内置角色基础数据范围不可修改', ERROR_CODES.BUILTIN_SCOPE_IMMUTABLE);
      }

      const before = await buildConfig(tenantId, role);
      const requested = normalizeRequest(payload);

      // 版本校验先于空改动短路，避免用陈旧版本号「假装成功」
      if (role.configVersion !== payload.expectedVersion) {
        const error = new DomainError('配置已被他人修改，请重新加载', ERROR_CODES.ROLE_CONFIG_VERSION_CONFLICT);
        error.details = { currentVersion: role.configVersion };
        throw error;
      }

      if (isUnchanged(before, requested)) {
        return { changed: false, savedAt: toIso(role.updatedAt), config: before };
      }

      await withTransaction(async (connection) => {
        const lockedTenant = await tenantRepository.lockTenant(connection, tenantId);
        if (!lockedTenant) throw new DomainError('租户不存在', ERROR_CODES.TENANT_CONTEXT_MISSING);

        const lockedRole = await roleRepository.lockById(tenantId, roleId, connection);
        if (!lockedRole) throw new DomainError('角色不存在', ERROR_CODES.NOT_FOUND);

        if (lockedRole.configVersion !== payload.expectedVersion) {
          const error = new DomainError('配置已被他人修改，请重新加载', ERROR_CODES.ROLE_CONFIG_VERSION_CONFLICT);
          error.details = { currentVersion: lockedRole.configVersion };
          throw error;
        }

        const actionIds = await resolveActionIds(
          tenantId,
          requested.functionPermissions,
          before.disabledReferences.functionCodes,
          connection,
        );
        const fieldGrants = await resolveFieldGrants(
          tenantId,
          requested.fieldPermissions,
          before.disabledReferences.fieldRefs,
          connection,
        );
        const dimensionRules = await resolveDimensionRules(
          tenantId,
          requested.dataScope.dimensions,
          before,
          connection,
        );

        await roleActionPermissionRepository.replaceAll(connection, tenantId, roleId, actionIds);
        await roleFieldPermissionRepository.replaceAll(connection, tenantId, roleId, fieldGrants);
        await roleDimensionRuleRepository.replaceAll(connection, tenantId, roleId, dimensionRules);

        const affected = await roleRepository.updateConfig(
          {
            tenantId,
            roleId,
            baseScope: requested.dataScope.baseScope,
            defaultDimensionPolicy: requested.dataScope.defaultDimensionPolicy,
            expectedVersion: payload.expectedVersion,
          },
          connection,
        );

        if (affected === 0) {
          throw new DomainError('配置已被他人修改，请重新加载', ERROR_CODES.ROLE_CONFIG_VERSION_CONFLICT);
        }

        await auditService.append(connection, {
          ...auditContext,
          module: AUDIT_MODULE.ROLE,
          action: 'role.permission.update',
          targetType: 'role',
          targetId: roleId,
          result: AUDIT_RESULT.SUCCESS,
          before: {
            baseScope: before.dataScope.baseScope,
            defaultDimensionPolicy: before.dataScope.defaultDimensionPolicy,
            functionPermissions: before.functionPermissions,
            fieldPermissions: before.fieldPermissions,
            dimensions: before.dataScope.dimensions,
          },
          after: {
            baseScope: requested.dataScope.baseScope,
            defaultDimensionPolicy: requested.dataScope.defaultDimensionPolicy,
            functionPermissions: requested.functionPermissions,
            fieldPermissions: requested.fieldPermissions,
            dimensions: requested.dataScope.dimensions,
          },
          diff: {
            baseScope: { from: before.dataScope.baseScope, to: requested.dataScope.baseScope },
            defaultDimensionPolicy: {
              from: before.dataScope.defaultDimensionPolicy,
              to: requested.dataScope.defaultDimensionPolicy,
            },
            actions: diffStringSets(before.functionPermissions, requested.functionPermissions),
            fields: diffFieldGrants(before.fieldPermissions, requested.fieldPermissions),
            dimensions: diffDimensionRules(before.dataScope.dimensions, requested.dataScope.dimensions),
          },
        });
      });

      const updated = await loadRoleOrThrow(tenantId, roleId);
      const config = await buildConfig(tenantId, updated);

      return { changed: true, savedAt: toIso(updated.updatedAt), config };
    },
  };
}
