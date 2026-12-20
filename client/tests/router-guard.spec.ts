import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import router from '@/router';
import { clearAccessToken, setAccessToken } from '@/utils/access-token';

// 登录态只存在于内存：store 创建时从 access-token 模块读取当前令牌
beforeEach(() => {
  clearAccessToken();
  localStorage.clear();
  sessionStorage.clear();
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
