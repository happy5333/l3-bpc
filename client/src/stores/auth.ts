import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import {
  fetchMe,
  login as loginApi,
  logout as logoutApi,
  type LoginPayload,
  type LoginResult,
  type UserProfile,
} from '@/api/auth';
import { clearAccessToken, getAccessToken, setAccessToken } from '@/utils/access-token';
import { restoreSession } from '@/api/http';
import { usePermissionStore } from '@/stores/permission';

export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref<string | null>(getAccessToken());
  const user = ref<UserProfile | null>(null);
  const isAuthenticated = computed(() => Boolean(accessToken.value));

  function applySession(session: LoginResult) {
    setAccessToken(session.token);
    accessToken.value = session.token;
    // 资料与权限统一由 loadProfile 拉取：这里若写入残缺 profile，loadProfile 会误判为已加载，
    // 导致权限 store 永远为空、侧边栏「系统管理」等按权限显示的菜单被全部隐藏
    user.value = null;
  }

  async function login(payload: LoginPayload): Promise<LoginResult> {
    const session = await loginApi(payload);

    applySession(session);

    return session;
  }

  // 启动/刷新页面时凭 httpOnly Cookie 静默恢复登录态
  async function bootstrap(): Promise<void> {
    if (accessToken.value) return;

    try {
      applySession(await restoreSession());
    } catch {
      clear();
    }
  }

  async function loadProfile(force = false): Promise<UserProfile> {
    if (!force && user.value && usePermissionStore().loaded) return user.value;

    const profile = await fetchMe();
    user.value = profile;
    usePermissionStore().apply(profile);

    return profile;
  }

  async function logout() {
    try {
      // 服务端吊销 refresh token 并清除 Cookie
      await logoutApi();
    } finally {
      clear();
    }
  }

  function clear() {
    clearAccessToken();
    accessToken.value = null;
    user.value = null;
    usePermissionStore().reset();
  }

  return {
    accessToken,
    user,
    isAuthenticated,
    login,
    bootstrap,
    loadProfile,
    logout,
    clear,
  };
});
