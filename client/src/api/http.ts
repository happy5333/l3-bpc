import axios, { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import { ElMessage } from 'element-plus';
import { clearAccessToken, getAccessToken, setAccessToken } from '@/utils/access-token';
import { withAuthLock } from '@/utils/auth-lock';
import { redirectToLogin } from '@/utils/navigation';

export interface ApiError {
  code: number;
  message: string;
}

interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export interface SessionData {
  id: number;
  email: string;
  createdAt: string;
  token: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
  /** 为 true 时拦截器只 reject，不弹全局错误提示（供页面内联渲染状态） */
  silent?: boolean;
}

export interface RequestOptions extends AxiosRequestConfig {
  /** 为 true 时拦截器只 reject，不弹全局错误提示 */
  silent?: boolean;
}

export const http = axios.create({
  baseURL: '/api',
  timeout: 10_000,
  // refresh token 在 httpOnly Cookie 中，跨源部署时也需要携带
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

http.interceptors.request.use((config) => {
  const token = getAccessToken();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

// 绕过拦截器，避免刷新失败时重复提示与循环重试
async function requestRefresh(): Promise<SessionData> {
  const response = await axios.post<ApiResponse<SessionData>>('/api/auth/refresh', undefined, {
    timeout: 10_000,
    withCredentials: true,
  });

  return response.data.data;
}

// 启动时静默恢复登录态：失败视为未登录，不提示、不跳转
export async function restoreSession(): Promise<SessionData> {
  const session = await withAuthLock(requestRefresh);

  setAccessToken(session.token);

  return session;
}

let refreshPromise: Promise<SessionData> | null = null;

function isAuthEndpoint(url: string) {
  return ['/auth/login', '/auth/refresh', '/auth/logout'].some((path) => url.includes(path));
}

function handleSessionExpired() {
  clearAccessToken();
  ElMessage.error('登录已过期，请重新登录');
  redirectToLogin();
}

function getRefreshedSession(): Promise<SessionData> {
  if (!refreshPromise) {
    refreshPromise = withAuthLock(requestRefresh)
      .then((session) => {
        setAccessToken(session.token);
        return session;
      })
      .catch((error) => {
        handleSessionExpired();
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

http.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<{ code?: number; message?: string; data?: unknown }>) => {
    const config = error.config as RetriableConfig | undefined;
    const url = config?.url ?? '';
    const code = error.response?.data?.code;

    if (error.response?.status === 401 && code === 1007 && config && !config._retry && !isAuthEndpoint(url)) {
      config._retry = true;

      let session: SessionData;

      try {
        session = await getRefreshedSession();
      } catch (refreshError) {
        // 刷新失败的清理与提示由 getRefreshedSession 单次执行
        return Promise.reject(refreshError);
      }

      config.headers.Authorization = `Bearer ${session.token}`;

      // 重放失败按普通请求错误处理，不影响刚刷新的会话
      return http(config);
    }

    const payload = error.response?.data;
    // 校验类错误后端把字段级原因放在 data 数组里，优先展示首条具体原因，
    // 否则用户只能看到笼统的「参数校验失败」
    const detail = Array.isArray(payload?.data)
      ? (payload.data[0] as { message?: string } | undefined)
      : undefined;

    const apiError: ApiError = {
      code: payload?.code ?? -1,
      message: detail?.message ?? payload?.message ?? '网络异常，请稍后重试',
    };

    if (!config?.silent) {
      ElMessage.error(apiError.message);
    }

    return Promise.reject(apiError);
  },
);

export async function get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await http.get<ApiResponse<T>>(url, config);
  return response.data.data;
}

export async function post<T>(url: string, payload?: unknown, config?: RequestOptions): Promise<T> {
  // 未传 config 时保持两参调用，避免多出的 undefined 影响既有调用方的记录与断言
  const response = config
    ? await http.post<ApiResponse<T>>(url, payload, config)
    : await http.post<ApiResponse<T>>(url, payload);

  return response.data.data;
}

export async function put<T>(url: string, payload?: unknown): Promise<T> {
  const response = await http.put<ApiResponse<T>>(url, payload);
  return response.data.data;
}

export async function patch<T>(url: string, payload?: unknown): Promise<T> {
  const response = await http.patch<ApiResponse<T>>(url, payload);
  return response.data.data;
}

export async function del<T>(url: string): Promise<T> {
  const response = await http.delete<ApiResponse<T>>(url);
  return response.data.data;
}

