import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

vi.mock('@/api/http', () => ({ restoreSession: vi.fn() }));
vi.mock('@/api/auth', () => ({
  register: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  fetchMe: vi.fn(),
}));

import { restoreSession } from '@/api/http';
import { useAuthStore } from '@/stores/auth';
import { clearAccessToken, getAccessToken } from '@/utils/access-token';

const session = {
  id: 1,
  email: 'user@example.test',
  createdAt: '2026-01-01T00:00:00.000Z',
  token: 'restored-token',
  tokenType: 'Bearer' as const,
  expiresIn: 900,
};

beforeEach(() => {
  clearAccessToken();
  localStorage.clear();
  sessionStorage.clear();
  setActivePinia(createPinia());
});

describe('T-27 刷新页面后凭 httpOnly Cookie 静默恢复登录态', () => {
  it('恢复成功：写入内存令牌与用户信息，不写任何 storage', async () => {
    vi.mocked(restoreSession).mockResolvedValue(session);

    const auth = useAuthStore();

    await auth.bootstrap();

    expect(auth.isAuthenticated).toBe(true);
    expect(auth.user?.email).toBe(session.email);
    expect(getAccessToken()).toBe('restored-token');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('恢复失败：不抛错、保持未登录，且不提示', async () => {
    vi.mocked(restoreSession).mockRejectedValue(new Error('no cookie'));

    const auth = useAuthStore();

    await expect(auth.bootstrap()).resolves.toBeUndefined();

    expect(auth.isAuthenticated).toBe(false);
    expect(auth.user).toBeNull();
    expect(getAccessToken()).toBeNull();
  });

  it('已有内存令牌时不重复请求 refresh', async () => {
    const auth = useAuthStore();

    vi.mocked(restoreSession).mockResolvedValue(session);
    await auth.bootstrap();
    vi.mocked(restoreSession).mockClear();

    await auth.bootstrap();

    expect(restoreSession).not.toHaveBeenCalled();
  });
});
