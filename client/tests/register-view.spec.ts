import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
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

import { register as registerApi } from '@/api/auth';
import RegisterView from '@/views/RegisterView.vue';

async function mountRegister() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/register', name: 'register', component: RegisterView },
      { path: '/login', name: 'login', component: { template: '<div>login</div>' } },
    ],
  });

  await router.push('/register');
  await router.isReady();

  const wrapper = mount(RegisterView, {
    global: { plugins: [router, ElementPlus] },
  });

  return { wrapper, router };
}

async function fillForm(wrapper: ReturnType<typeof mount>, values: string[]) {
  const inputs = wrapper.findAll('input');

  for (let index = 0; index < values.length; index += 1) {
    await inputs[index].setValue(values[index]);
  }
}

function fieldErrors(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll('.el-form-item__error').map((node) => node.text());
}

async function settleValidation() {
  // el-form-item 的校验结果经 refDebounced(validateState, 100) 延迟后才渲染错误文案
  await new Promise((resolve) => setTimeout(resolve, 150));
  await flushPromises();
}

beforeEach(() => {
  vi.mocked(registerApi).mockReset();
});

describe('T-9 注册表单前端校验：非法输入不发请求', () => {
  it('空表单提交：回填必填错误且不调用注册接口', async () => {
    const { wrapper } = await mountRegister();

    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(registerApi).not.toHaveBeenCalled();
    await settleValidation();
    const errors = fieldErrors(wrapper).join(' ');

    expect(errors).toContain('请输入邮箱');
    expect(errors).toContain('请输入密码');
    expect(errors).toContain('请再次输入密码');

    wrapper.unmount();
  });

  it('非法邮箱：回填格式错误且不调用注册接口', async () => {
    const { wrapper } = await mountRegister();

    await fillForm(wrapper, ['not-an-email', 'abc12345', 'abc12345']);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(registerApi).not.toHaveBeenCalled();
    await settleValidation();
    expect(fieldErrors(wrapper).join(' ')).toContain('邮箱格式不正确');

    wrapper.unmount();
  });

  it('弱密码（纯数字）：回填复杂度错误且不调用注册接口', async () => {
    const { wrapper } = await mountRegister();

    await fillForm(wrapper, ['user@example.com', '12345678', '12345678']);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(registerApi).not.toHaveBeenCalled();
    await settleValidation();
    expect(fieldErrors(wrapper).join(' ')).toContain('密码需包含字母和数字');

    wrapper.unmount();
  });

  it('两次密码不一致：回填确认密码错误且不调用注册接口', async () => {
    const { wrapper } = await mountRegister();

    await fillForm(wrapper, ['user@example.com', 'abc12345', 'abc12346']);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(registerApi).not.toHaveBeenCalled();
    await settleValidation();
    expect(fieldErrors(wrapper).join(' ')).toContain('两次输入的密码不一致');

    wrapper.unmount();
  });
});

describe('T-10 服务端 409 重复邮箱回填', () => {
  it('注册接口返回 1002 时在邮箱字段回填「该邮箱已被注册」', async () => {
    vi.mocked(registerApi).mockRejectedValue({ code: 1002, message: '该邮箱已被注册' });

    const { wrapper, router } = await mountRegister();

    await fillForm(wrapper, ['User@Example.com', 'abc12345', 'abc12345']);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(registerApi).toHaveBeenCalledWith({ email: 'user@example.com', password: 'abc12345' });
    await settleValidation();
    expect(fieldErrors(wrapper).join(' ')).toContain('该邮箱已被注册');
    expect(router.currentRoute.value.name).toBe('register');

    wrapper.unmount();
  });
});
