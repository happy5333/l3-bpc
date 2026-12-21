import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('element-plus', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('element-plus');

  return { ...actual, ElMessage: { error: vi.fn(), success: vi.fn() } };
});

vi.mock('@/utils/navigation', () => ({ redirectToLogin: vi.fn() }));

// 默认直接执行任务；接线用例通过调用次数断言锁确实被使用
vi.mock('@/utils/auth-lock', () => ({
  withAuthLock: vi.fn((task: () => Promise<unknown>) => task()),
}));

import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { ElMessage } from 'element-plus';
import { get, http, restoreSession } from '@/api/http';
import { logout } from '@/api/auth';
import { clearAccessToken, getAccessToken, setAccessToken } from '@/utils/access-token';
import { withAuthLock } from '@/utils/auth-lock';
import { redirectToLogin } from '@/utils/navigation';

const profile = { id: 1, email: 'user@example.test', createdAt: '2026-01-01T00:00:00.000Z' };

// refresh 接口响应体：refresh token 只在 httpOnly Cookie 中往返，响应体不含任何令牌
const refreshedSession = {
  id: profile.id,
  email: profile.email,
  createdAt: profile.createdAt,
  token: 'fresh-token',
  tokenType: 'Bearer',
  expiresIn: 900,
};

function okResponse<T>(data: T): AxiosResponse {
  return {
    data: { code: 0, message: 'ok', data },
    status: 200,
    statusText: 'OK',
    headers: {},
  } as AxiosResponse;
}

function unauthorizedError(config: InternalAxiosRequestConfig) {
  return new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, {
    status: 401,
    statusText: 'Unauthorized',
    headers: {},
    config,
    data: { code: 1007, message: '缺少访问令牌', data: null },
  });
}

function installAdapter() {
  http.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    if (config.headers?.Authorization !== 'Bearer fresh-token') {
      throw unauthorizedError(config);
    }

    return {
      data: { code: 0, message: 'ok', data: profile },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    } as AxiosResponse;
  };
}

beforeEach(() => {
  clearAccessToken();
  localStorage.clear();
  sessionStorage.clear();
  vi.mocked(withAuthLock).mockClear();
  installAdapter();
});

describe('T-28 access token 过期后自动刷新', () => {
  it('并发请求只触发一次刷新，重放后全部成功，令牌只写内存', async () => {
    setAccessToken('expired-token');

    const refreshSpy = vi.spyOn(axios, 'post').mockResolvedValue(okResponse(refreshedSession));

    const [first, second] = await Promise.all([get<typeof profile>('/auth/me'), get<typeof profile>('/auth/me')]);

    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(refreshSpy).toHaveBeenCalledWith('/api/auth/refresh', undefined, {
      timeout: 10_000,
      withCredentials: true,
    });
    expect(first.email).toBe(profile.email);
    expect(second.email).toBe(profile.email);
    expect(getAccessToken()).toBe('fresh-token');
    // access token 只存在内存中，不落 localStorage / sessionStorage
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(redirectToLogin).not.toHaveBeenCalled();
  });
});

describe('T-29 refresh token 失效', () => {
  it('清空内存令牌、提示一次过期并跳转登录页', async () => {
    setAccessToken('expired-token');

    vi.spyOn(axios, 'post').mockRejectedValue(new Error('refresh failed'));

    await expect(get('/auth/me')).rejects.toBeDefined();

    expect(getAccessToken()).toBeNull();
    expect(ElMessage.error).toHaveBeenCalledTimes(1);
    expect(ElMessage.error).toHaveBeenCalledWith('登录已过期，请重新登录');
    expect(redirectToLogin).toHaveBeenCalledTimes(1);
  });
});

describe('T-35 跨标签锁接线', () => {
  it('启动静默恢复在锁内刷新，成功后只写内存', async () => {
    vi.spyOn(axios, 'post').mockResolvedValue(okResponse(refreshedSession));

    const session = await restoreSession();

    expect(session.email).toBe(profile.email);
    expect(withAuthLock).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBe('fresh-token');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('401 自动刷新同样经锁执行，并发只取一次锁', async () => {
    setAccessToken('expired-token');

    vi.spyOn(axios, 'post').mockResolvedValue(okResponse(refreshedSession));

    await Promise.all([get('/auth/me'), get('/auth/me')]);

    expect(withAuthLock).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBe('fresh-token');
  });

  it('登出与刷新共用同一把锁', async () => {
    const logoutSpy = vi.spyOn(http, 'post').mockResolvedValue(okResponse(null));

    await logout();

    expect(withAuthLock).toHaveBeenCalledTimes(1);
    expect(logoutSpy).toHaveBeenCalledWith('/auth/logout', undefined);
  });
});
