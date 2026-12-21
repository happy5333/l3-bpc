import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { RoleBrief } from '@/types/system';

interface ProfileLike {
  effectivePermissions?: string[] | null;
  permissionsDeterminable?: boolean;
  roles?: RoleBrief[];
}

/**
 * 当前账号的有效操作权限（来自 /api/auth/me）。
 * 多角色且无超管时后端无法确定权限集合，此时 determinable = false。
 */
export const usePermissionStore = defineStore('permission', () => {
  const codes = ref<string[]>([]);
  const determinable = ref(true);
  const loaded = ref(false);

  const codeSet = computed(() => new Set(codes.value));

  function apply(profile: ProfileLike | null) {
    codes.value = profile?.effectivePermissions ?? [];
    determinable.value = profile?.permissionsDeterminable ?? true;
    loaded.value = true;
  }

  function reset() {
    codes.value = [];
    determinable.value = true;
    loaded.value = false;
  }

  function has(code: string): boolean {
    return codeSet.value.has(code);
  }

  function hasAny(required: string[]): boolean {
    return required.some((code) => codeSet.value.has(code));
  }

  return { codes, determinable, loaded, apply, reset, has, hasAny };
});
