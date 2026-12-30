import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { RoleBrief } from '@/types/system';

interface ProfileLike {
  effectivePermissions?: string[] | null;
  permissionsDeterminable?: boolean;
  roles?: RoleBrief[];
  effectiveFieldPermissions?: FieldGrantBrief[] | null;
}

export interface FieldGrantBrief {
  menuCode: string;
  fieldCode: string;
  canView: boolean;
  canMask: boolean;
  canEdit: boolean;
  canExport: boolean;
}

type FieldFlag = 'canView' | 'canMask' | 'canEdit' | 'canExport';

/**
 * 当前账号的有效操作权限 + 字段权限（来自 /api/auth/me）。
 * 多角色且无超管时后端无法确定权限集合，此时 determinable = false。
 */
export const usePermissionStore = defineStore('permission', () => {
  const codes = ref<string[]>([]);
  const determinable = ref(true);
  const loaded = ref(false);
  const fieldGrants = ref<FieldGrantBrief[]>([]);

  const codeSet = computed(() => new Set(codes.value));
  const fieldGrantMap = computed(() => {
    const map = new Map<string, FieldGrantBrief>();
    for (const grant of fieldGrants.value) {
      map.set(`${grant.menuCode}.${grant.fieldCode}`, grant);
    }
    return map;
  });

  function apply(profile: ProfileLike | null) {
    codes.value = profile?.effectivePermissions ?? [];
    determinable.value = profile?.permissionsDeterminable ?? true;
    fieldGrants.value = profile?.effectiveFieldPermissions ?? [];
    loaded.value = true;
  }

  function reset() {
    codes.value = [];
    determinable.value = true;
    fieldGrants.value = [];
    loaded.value = false;
  }

  function has(code: string): boolean {
    return codeSet.value.has(code);
  }

  function hasAny(required: string[]): boolean {
    return required.some((code) => codeSet.value.has(code));
  }

  /**
   * 字段级权限查询。menuCode 物理菜单 code；fieldCode 与 permission_fields.code 一致（snake_case）。
   * 未找到授权记录时返回 false（默认拒绝，与后端字段权限模型一致）。
   */
  function hasFieldFlag(menuCode: string, fieldCode: string, flag: FieldFlag): boolean {
    const grant = fieldGrantMap.value.get(`${menuCode}.${fieldCode}`);
    return Boolean(grant?.[flag]);
  }

  function canViewField(menuCode: string, fieldCode: string): boolean {
    return hasFieldFlag(menuCode, fieldCode, 'canView');
  }

  function canEditField(menuCode: string, fieldCode: string): boolean {
    return hasFieldFlag(menuCode, fieldCode, 'canEdit');
  }

  return {
    codes,
    determinable,
    loaded,
    fieldGrants,
    apply,
    reset,
    has,
    hasAny,
    hasFieldFlag,
    canViewField,
    canEditField,
  };
});
