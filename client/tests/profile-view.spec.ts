import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import ElementPlus from 'element-plus';

vi.mock('element-plus', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('element-plus');

  return { ...actual, ElMessage: { error: vi.fn(), success: vi.fn() } };
});

vi.mock('@/api/auth', () => ({
  register: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  fetchMe: vi.fn(),
}));

import { fetchMe, logout as logoutApi } from '@/api/auth';
import ProfileView from '@/views/ProfileView.vue';
import { clearAccessToken, getAccessToken, setAccessToken } from '@/utils/access-token';

const profile = { id: 1, email: 'user@example.test', createdAt: '2026-01-01T00:00:00.000Z' };

async function mountProfile() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/profile', name: 'profile', component: ProfileView },
      { path: '/login', name: 'login', component: { template: '<div>login</div>' } },
    ],
  });
  const pinia = createPinia();

  setActivePinia(pinia);
  await router.push('/profile');
  await router.isReady();

  const wrapper = mount(ProfileView, { global: { plugins: [pinia, router, ElementPlus] } });

  await flushPromises();

  return { wrapper, router };
}

beforeEach(() => {
  clearAccessToken();
  localStorage.clear();
  sessionStorage.clear();
  vi.mocked(fetchMe).mockReset();
  vi.mocked(logoutApi).mockReset();
  vi.mocked(fetchMe).mockResolvedValue(profile);
  vi.mocked(logoutApi).mockResolvedValue(null);
});

describe('T-26 /profile 渲染账号信息', () => {
  it('展示当前用户邮箱', async () => {
    const { wrapper } = await mountProfile();

    expect(wrapper.text()).toContain(profile.email);

    wrapper.unmount();
  });
});

describe('T-30 退出登录', () => {
  it('无需传参（凭 Cookie）调用登出、清空内存令牌并返回 /login', async () => {
    setAccessToken('rotated-access');

    const { wrapper, router } = await mountProfile();

    await wrapper.find('.logout-button').trigger('click');
    await flushPromises();

    // refresh token 在 httpOnly Cookie 中，前端不再传任何令牌参数
    expect(logoutApi).toHaveBeenCalledTimes(1);
    expect(logoutApi).toHaveBeenCalledWith();
    expect(getAccessToken()).toBeNull();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(router.currentRoute.value.name).toBe('login');

    wrapper.unmount();
  });
});
