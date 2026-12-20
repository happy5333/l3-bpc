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
  requestPasswordReset: vi.fn(),
  verifyResetToken: vi.fn(),
  resetPassword: vi.fn(),
}));

import { ElMessage } from 'element-plus';
import { requestPasswordReset, resetPassword, verifyResetToken } from '@/api/auth';
import ForgotPasswordView from '@/views/ForgotPasswordView.vue';
import ResetPasswordView from '@/views/ResetPasswordView.vue';

const SUCCESS_TEXT = '如果该邮箱已注册，我们已发送重置邮件';
const INVALID_TEXT = '重置链接无效或已过期，请重新申请';

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: { template: '<div>login</div>' } },
      { path: '/forgot-password', name: 'forgot-password', component: { template: '<div>forgot</div>' } },
      { path: '/reset-password', name: 'reset-password', component: { template: '<div>reset</div>' } },
    ],
  });
}

async function mountForgot() {
  const router = createTestRouter();
  const pinia = createPinia();

  setActivePinia(pinia);
  await router.push('/forgot-password');
  await router.isReady();

  const wrapper = mount(ForgotPasswordView, { global: { plugins: [pinia, router, ElementPlus] } });

  return { wrapper, router };
}

async function mountReset(query: Record<string, string> = { token: 'opaque-token' }) {
  const router = createTestRouter();
  const pinia = createPinia();

  setActivePinia(pinia);
  await router.push({ name: 'reset-password', query });
  await router.isReady();

  const wrapper = mount(ResetPasswordView, { global: { plugins: [pinia, router, ElementPlus] } });

  await flushPromises();

  return { wrapper, router };
}

// el-form-item 的校验结果经 refDebounced(validateState, 100) 延迟后才渲染错误文案
async function settleValidation() {
  await new Promise((resolve) => setTimeout(resolve, 150));
  await flushPromises();
}

function fieldErrors(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll('.el-form-item__error').map((node) => node.text());
}

beforeEach(() => {
  vi.mocked(requestPasswordReset).mockReset();
  vi.mocked(verifyResetToken).mockReset();
  vi.mocked(resetPassword).mockReset();
  vi.mocked(ElMessage.error).mockClear();
  vi.mocked(ElMessage.success).mockClear();
});

describe('F-2 申请重置：邮箱归一化、统一成功文案、按钮倒计时', () => {
  it('提交前 trim + 小写，成功后展示统一文案并禁用按钮', async () => {
    vi.mocked(requestPasswordReset).mockResolvedValue({ accepted: true });

    const { wrapper } = await mountForgot();

    await wrapper.findAll('input')[0].setValue(' User@Example.com ');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(requestPasswordReset).toHaveBeenCalledWith('user@example.com');
    expect(wrapper.text()).toContain(SUCCESS_TEXT);

    const button = wrapper.find('button');
    expect(button.attributes('disabled')).toBeDefined();
    expect(button.text()).toContain('重新发送（60s）');
  });

  it('邮箱格式非法时不发起请求', async () => {
    const { wrapper } = await mountForgot();

    await wrapper.findAll('input')[0].setValue('not-an-email');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(requestPasswordReset).not.toHaveBeenCalled();
  });
});

describe('F-3 申请失败不进入成功态', () => {
  it('请求失败时保留表单，不展示成功文案', async () => {
    vi.mocked(requestPasswordReset).mockRejectedValue({ code: 1003, message: '请求过于频繁' });

    const { wrapper } = await mountForgot();

    await wrapper.findAll('input')[0].setValue('user@example.com');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(requestPasswordReset).toHaveBeenCalled();
    expect(wrapper.text()).not.toContain(SUCCESS_TEXT);
    expect(wrapper.find('form').exists()).toBe(true);
  });
});

describe('F-4 打开重置页即校验令牌', () => {
  it('令牌可用时展示设置新密码表单', async () => {
    vi.mocked(verifyResetToken).mockResolvedValue({ valid: true, expiresAt: '2026-12-20T10:30:00.000Z' });

    const { wrapper } = await mountReset();

    expect(verifyResetToken).toHaveBeenCalledWith('opaque-token');
    expect(wrapper.findAll('input')).toHaveLength(2);
    expect(wrapper.text()).not.toContain(INVALID_TEXT);
  });

  it('令牌不可用时展示失效态与重新申请入口', async () => {
    vi.mocked(verifyResetToken).mockResolvedValue({ valid: false });

    const { wrapper } = await mountReset();

    expect(wrapper.text()).toContain(INVALID_TEXT);
    expect(wrapper.find('a[href="/forgot-password"]').exists()).toBe(true);
  });

  it('校验请求抛出 1020 时同样进入失效态，且不触发全局提示', async () => {
    vi.mocked(verifyResetToken).mockRejectedValue({ code: 1020, message: INVALID_TEXT });

    const { wrapper } = await mountReset();

    expect(wrapper.text()).toContain(INVALID_TEXT);
    expect(ElMessage.error).not.toHaveBeenCalled();
  });

  it('缺少 token 时直接进入失效态，不发起校验请求', async () => {
    const { wrapper } = await mountReset({});

    expect(verifyResetToken).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain(INVALID_TEXT);
  });
});

describe('F-5 提交新密码', () => {
  it('成功后清空令牌并跳转登录页', async () => {
    vi.mocked(verifyResetToken).mockResolvedValue({ valid: true });
    vi.mocked(resetPassword).mockResolvedValue({ reset: true });

    const { wrapper, router } = await mountReset();
    const inputs = wrapper.findAll('input');

    await inputs[0].setValue('newpass123');
    await inputs[1].setValue('newpass123');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(resetPassword).toHaveBeenCalledWith({ token: 'opaque-token', password: 'newpass123' });
    expect(router.currentRoute.value.name).toBe('login');
    expect(router.currentRoute.value.query.token).toBeUndefined();
  });

  it('后端返回 1020 时切换到失效态', async () => {
    vi.mocked(verifyResetToken).mockResolvedValue({ valid: true });
    vi.mocked(resetPassword).mockRejectedValue({ code: 1020, message: INVALID_TEXT });

    const { wrapper, router } = await mountReset();
    const inputs = wrapper.findAll('input');

    await inputs[0].setValue('newpass123');
    await inputs[1].setValue('newpass123');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain(INVALID_TEXT);
    expect(router.currentRoute.value.name).toBe('reset-password');
  });
});

describe('F-6 密码规则与注册一致', () => {
  it('纯字母密码不通过校验', async () => {
    vi.mocked(verifyResetToken).mockResolvedValue({ valid: true });

    const { wrapper } = await mountReset();
    const inputs = wrapper.findAll('input');

    await inputs[0].setValue('abcdefgh');
    await inputs[1].setValue('abcdefgh');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(resetPassword).not.toHaveBeenCalled();
    await settleValidation();
    expect(fieldErrors(wrapper).join(' ')).toContain('密码需为 8-64 位且包含字母和数字');
  });

  it('超过 72 字节的密码不通过校验', async () => {
    vi.mocked(verifyResetToken).mockResolvedValue({ valid: true });

    const { wrapper } = await mountReset();
    const inputs = wrapper.findAll('input');
    const overLong = `a1${'中'.repeat(24)}`;

    await inputs[0].setValue(overLong);
    await inputs[1].setValue(overLong);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(resetPassword).not.toHaveBeenCalled();
    await settleValidation();
    expect(fieldErrors(wrapper).join(' ')).toContain('密码 UTF-8 长度不能超过 72 字节');
  });

  it('两次输入不一致时不发起请求', async () => {
    vi.mocked(verifyResetToken).mockResolvedValue({ valid: true });

    const { wrapper } = await mountReset();
    const inputs = wrapper.findAll('input');

    await inputs[0].setValue('newpass123');
    await inputs[1].setValue('newpass456');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(resetPassword).not.toHaveBeenCalled();
    await settleValidation();
    expect(fieldErrors(wrapper).join(' ')).toContain('两次输入的密码不一致');
  });
});
