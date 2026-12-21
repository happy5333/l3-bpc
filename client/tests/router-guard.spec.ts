import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

// 本文件只断言导航结果。页面组件体量大（本机单文件转换耗时远超用例超时），
// 且守卫放行后会调用 /auth/me 拉取资料，这些都与守卫逻辑无关，统一用桩隔离。
vi.mock('@/views/layout/DashboardLayout.vue', () => ({
  default: { name: 'DashboardLayoutStub', render: () => null },
}));
vi.mock('@/views/DashboardView.vue', () => ({
  default: { name: 'DashboardViewStub', render: () => null },
}));
vi.mock('@/views/LoginView.vue', () => ({
  default: { name: 'LoginViewStub', render: () => null },
}));
vi.mock('@/views/ForgotPasswordView.vue', () => ({
  default: { name: 'ForgotPasswordViewStub', render: () => null },
}));
vi.mock('@/views/ResetPasswordView.vue', () => ({
  default: { name: 'ResetPasswordViewStub', render: () => null },
}));
vi.mock('@/api/http', () => ({ restoreSession: vi.fn() }));

const fetchMe = vi.fn();

vi.mock('@/api/auth', () => ({
  register: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  fetchMe: (...args: unknown[]) => fetchMe(...args),
}));

import router from '@/router';
import { clearAccessToken, setAccessToken } from '@/utils/access-token';

const PROFILE = {
  id: 1,
  email: 'admin@example.com',
  createdAt: '2026-12-18T00:00:00.000Z',
  roles: [{ id: 1, code: 'super_admin', name: '超级管理员' }],
  effectivePermissions: ['user:read', 'role:read', 'org:read', 'cycle:read'],
  permissionsDeterminable: true,
};

// 登录态只存在于内存：store 创建时从 access-token 模块读取当前令牌
beforeEach(() => {
  clearAccessToken();
  localStorage.clear();
  sessionStorage.clear();
  fetchMe.mockReset();
  fetchMe.mockResolvedValue(PROFILE);
});

describe('T-27 路由守卫与登录态', () => {
  it('已登录（内存中存在 access token）时访问 /login 返回 /dashboard', async () => {
    setAccessToken('access-token');
    setActivePinia(createPinia());

    await router.push('/dashboard');
    expect(router.currentRoute.value.name).toBe('dashboard');

    await router.push('/login');
    expect(router.currentRoute.value.name).toBe('dashboard');
  });

  it('未登录时访问 /dashboard 跳转 /login 并携带 redirect', async () => {
    setActivePinia(createPinia());

    await router.push('/login');
    await router.push('/dashboard');

    expect(router.currentRoute.value.name).toBe('login');
    expect(router.currentRoute.value.query.redirect).toBe('/dashboard');
  });

  it('F-7 找回密码两个页面为未登录可访问的公开路由', async () => {
    setActivePinia(createPinia());

    await router.push('/forgot-password');
    expect(router.currentRoute.value.name).toBe('forgot-password');
    expect(router.currentRoute.value.meta.guestOnly).toBe(true);

    await router.push('/reset-password?token=opaque-token');
    expect(router.currentRoute.value.name).toBe('reset-password');
    expect(router.currentRoute.value.meta.guestOnly).toBe(true);
    expect(router.currentRoute.value.query.token).toBe('opaque-token');
  });
});
