import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('element-plus', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('element-plus');

  return { ...actual, ElMessage: { error: vi.fn(), success: vi.fn() } };
});

vi.mock('@/utils/navigation', () => ({ redirectToLogin: vi.fn() }));

vi.mock('@/utils/auth-lock', () => ({
  withAuthLock: vi.fn((task: () => Promise<unknown>) => task()),
}));

import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { ElMessage } from 'element-plus';
import { http } from '@/api/http';
import { requestPasswordReset, resetPassword, verifyResetToken } from '@/api/auth';
import { clearAccessToken } from '@/utils/access-token';

const invalidTokenMessage = '重置链接无效或已过期，请重新申请';

type CapturedConfig = InternalAxiosRequestConfig & { silent?: boolean };

function installRejectingAdapter(captured: CapturedConfig[]) {
  http.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    captured.push(config);

    throw new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, {
      status: 401,
      statusText: 'Unauthorized',
      headers: {},
      config,
      data: { code: 1020, message: invalidTokenMessage, data: null },
    });
  };
}

beforeEach(() => {
  clearAccessToken();
  vi.mocked(ElMessage.error).mockClear();
});

describe('F-1 重置接口的全局错误提示开关', () => {
  it('三个函数使用规格约定的路径、方法与载荷', async () => {
    const captured: CapturedConfig[] = [];

    http.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      captured.push(config);

      const data = config.url?.endsWith('/verify')
        ? { valid: true }
        : config.url?.endsWith('/reset')
          ? { reset: true }
          : { accepted: true };

      return { data: { code: 0, message: 'ok', data }, status: 200, statusText: 'OK', headers: {}, config };
    };

    await requestPasswordReset('user@example.com');
    await verifyResetToken('opaque-token');
    await resetPassword({ token: 'opaque-token', password: 'abc12345' });

    expect(captured.map((config) => [config.method, config.url])).toEqual([
      ['post', '/auth/password/forgot'],
      ['post', '/auth/password/verify'],
      ['post', '/auth/password/reset'],
    ]);
    expect(captured.map((config) => JSON.parse(String(config.data)))).toEqual([
      { email: 'user@example.com' },
      { token: 'opaque-token' },
      { token: 'opaque-token', password: 'abc12345' },
    ]);
  });

  it('verifyResetToken 携带 silent，失败不触发全局错误提示', async () => {
    const captured: CapturedConfig[] = [];
    installRejectingAdapter(captured);

    await expect(verifyResetToken('opaque-token')).rejects.toMatchObject({ code: 1020 });

    expect(captured[0].silent).toBe(true);
    expect(ElMessage.error).not.toHaveBeenCalled();
  });

  it('resetPassword 未携带 silent，失败仍走全局提示', async () => {
    const captured: CapturedConfig[] = [];
    installRejectingAdapter(captured);

    await expect(
      resetPassword({ token: 'opaque-token', password: 'abc12345' }),
    ).rejects.toMatchObject({ code: 1020 });

    expect(captured[0].silent).toBeUndefined();
    expect(ElMessage.error).toHaveBeenCalledWith(invalidTokenMessage);
  });
});
