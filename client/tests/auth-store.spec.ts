import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

vi.mock('@/api/http', () => ({ restoreSession: vi.fn() }));
vi.mock('@/api/auth', () => ({
  register: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  fetchMe: vi.fn(),
}));

import { fetchMe } from '@/api/auth';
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
  it('恢复成功：写入内存令牌，资料留待 loadProfile 拉取，不写任何 storage', async () => {
    vi.mocked(restoreSession).mockResolvedValue(session);

    const auth = useAuthStore();

    await auth.bootstrap();

    expect(auth.isAuthenticated).toBe(true);
    expect(getAccessToken()).toBe('restored-token');
    // 会话接口只返回令牌：若在此写入残缺资料，loadProfile 会误判为已加载而跳过权限拉取
    expect(auth.user).toBeNull();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('恢复登录态后调用 loadProfile 才填充用户资料', async () => {
    vi.mocked(restoreSession).mockResolvedValue(session);
    vi.mocked(fetchMe).mockResolvedValue({
      id: session.id,
      email: session.email,
      createdAt: session.createdAt,
      effectivePermissions: ['dashboard:read'],
      permissionsDeterminable: true,
    });

    const auth = useAuthStore();

    await auth.bootstrap();
    await auth.loadProfile();

    expect(auth.user?.email).toBe(session.email);
    expect(fetchMe).toHaveBeenCalledTimes(1);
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
