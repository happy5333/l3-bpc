import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { usePermissionStore } from '@/stores/permission';
import { visibleNavItems, NAV_ITEMS } from '@/config/navigation';

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('权限 store 与导航可见性', () => {
  it('apply 注入有效权限，has / hasAny 判定正确', () => {
    const store = usePermissionStore();
    store.apply({ effectivePermissions: ['user:read', 'role:read'], permissionsDeterminable: true });

    expect(store.has('user:read')).toBe(true);
    expect(store.has('user:create')).toBe(false);
    expect(store.hasAny(['user:create', 'role:read'])).toBe(true);
    expect(store.determinable).toBe(true);
  });

  it('权限不可确定时视为无权限且 determinable=false', () => {
    const store = usePermissionStore();
    store.apply({ effectivePermissions: null, permissionsDeterminable: false });

    expect(store.has('user:read')).toBe(false);
    expect(store.determinable).toBe(false);
  });

  it('reset 清空权限', () => {
    const store = usePermissionStore();
    store.apply({ effectivePermissions: ['user:read'] });
    store.reset();

    expect(store.codes).toEqual([]);
    expect(store.loaded).toBe(false);
  });

  it('只保留有权限的系统管理菜单，全部无权限时整组隐藏', () => {
    const onlyUserRead = visibleNavItems(NAV_ITEMS, (code) => code === 'user:read');
    const systemGroup = onlyUserRead.find((item) => item.key === 'system');

    expect(systemGroup?.children?.map((child) => child.key)).toEqual(['system-users']);

    const none = visibleNavItems(NAV_ITEMS, () => false);
    expect(none.some((item) => item.key === 'system')).toBe(false);
    // 无权限要求的菜单仍然可见
    expect(none.some((item) => item.key === 'dashboard')).toBe(true);
  });
});
