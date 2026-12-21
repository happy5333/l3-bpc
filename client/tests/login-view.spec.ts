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

import { ElMessage } from 'element-plus';
import { login as loginApi } from '@/api/auth';
import LoginView from '@/views/LoginView.vue';
import { clearAccessToken, getAccessToken } from '@/utils/access-token';

const session = {
  id: 1,
  email: 'user@example.com',
  createdAt: '2026-01-01T00:00:00.000Z',
  token: 'access-token',
  tokenType: 'Bearer' as const,
  expiresIn: 900,
};

async function mountLogin() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: LoginView },
      { path: '/dashboard', name: 'dashboard', component: { template: '<div>dashboard</div>' } },
    ],
  });
  const pinia = createPinia();

  setActivePinia(pinia);
  await router.push('/login');
  await router.isReady();

  const wrapper = mount(LoginView, { global: { plugins: [pinia, router, ElementPlus] } });

  return { wrapper, router };
}

beforeEach(() => {
  clearAccessToken();
  localStorage.clear();
  sessionStorage.clear();
  vi.mocked(loginApi).mockReset();
});

describe('T-26 登录成功后跳转并保持登录态', () => {
  it('提交登录表单后令牌只写内存、不落 storage，并跳转 /dashboard', async () => {
    vi.mocked(loginApi).mockResolvedValue(session);

    const { wrapper, router } = await mountLogin();
    const inputs = wrapper.findAll('input');

    await inputs[0].setValue('User@Example.com');
    await inputs[1].setValue('abc12345');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(loginApi).toHaveBeenCalledWith({ email: 'user@example.com', password: 'abc12345' });
    expect(getAccessToken()).toBe('access-token');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    // refresh token 只存在于 httpOnly Cookie，页面脚本无法读取
    expect(document.cookie).not.toContain('bpc_refresh_token');
    expect(ElMessage.success).toHaveBeenCalledWith('登录成功');
    expect(router.currentRoute.value.name).toBe('dashboard');

    wrapper.unmount();
  });
});
