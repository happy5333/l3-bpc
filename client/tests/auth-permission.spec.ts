import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const fetchMe = vi.fn();

vi.mock('@/api/auth', () => ({
  login: vi.fn(async () => ({
    id: '281',
    email: 'admin@example.com',
    createdAt: '2026-12-18T00:00:00.000Z',
    token: 'test-token',
  })),
  fetchMe: (...args: unknown[]) => fetchMe(...args),
  logout: vi.fn(async () => undefined),
}));

vi.mock('@/api/http', () => ({
  restoreSession: vi.fn(async () => {
    throw new Error('no session');
  }),
}));

import { useAuthStore } from '@/stores/auth';
import { usePermissionStore } from '@/stores/permission';
import { NAV_ITEMS, visibleNavItems } from '@/config/navigation';

const PROFILE = {
  id: '281',
  email: 'admin@example.com',
  displayName: '管理员',
  createdAt: '2026-12-18T00:00:00.000Z',
  tenantId: '1',
  organizationId: '1',
  status: 'enabled' as const,
  lastLoginAt: null,
  roles: [{ id: '1', code: 'super_admin', name: '超级管理员' }],
  effectivePermissions: ['user:read', 'role:read', 'org:read', 'cycle:read'],
  permissionsDeterminable: true,
};

beforeEach(() => {
  setActivePinia(createPinia());
  fetchMe.mockReset();
  fetchMe.mockResolvedValue(PROFILE);
});

describe('登录后的权限加载与菜单可见性', () => {
  it('登录后 loadProfile 注入权限，系统管理四个子菜单可见', async () => {
    const auth = useAuthStore();
    const permission = usePermissionStore();

    await auth.login({ email: 'admin@example.com', password: 'Admin@12345' });
    // 登录响应不写入残缺 profile，权限仍为空
    expect(permission.loaded).toBe(false);

    await auth.loadProfile();

    expect(fetchMe).toHaveBeenCalledTimes(1);
    expect(permission.loaded).toBe(true);
    expect(permission.has('user:read')).toBe(true);

    const systemGroup = visibleNavItems(NAV_ITEMS, (code) => permission.has(code)).find(
      (item) => item.key === 'system',
    );
    expect(systemGroup?.children?.map((child) => child.key)).toEqual([
      'system-users',
      'system-roles',
      'system-orgs',
      'system-cycles',
    ]);
  });

  it('loadProfile 命中缓存后不再重复请求，退出登录清空权限', async () => {
    const auth = useAuthStore();
    const permission = usePermissionStore();

    await auth.loadProfile();
    await auth.loadProfile();
    expect(fetchMe).toHaveBeenCalledTimes(1);

    auth.clear();
    expect(permission.loaded).toBe(false);
    expect(permission.codes).toEqual([]);
  });
});
