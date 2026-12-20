import { get, post } from './http';
import type { SessionData } from './http';
import { withAuthLock } from '@/utils/auth-lock';
import type { RoleBrief } from '@/types/system';

export interface RegisterPayload {
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface UserProfile {
  id: number;
  email: string;
  createdAt: string;
  displayName?: string;
  tenantId?: number;
  organizationId?: number | null;
  status?: string;
  lastLoginAt?: string | null;
  roles?: RoleBrief[];
  /** 多角色且无超管时为 null，需结合 permissionsDeterminable 判断 */
  effectivePermissions?: string[] | null;
  permissionsDeterminable?: boolean;
  /** 角色（本期后端未下发，缺失时由 Dashboard mock 兜底） */
  role?: 'approver' | 'submitter';
}

export type RegisterResult = SessionData;
export type LoginResult = SessionData;

export function register(payload: RegisterPayload): Promise<RegisterResult> {
  return post<RegisterResult>('/auth/register', payload);
}

export function login(payload: LoginPayload): Promise<LoginResult> {
  return post<LoginResult>('/auth/login', payload);
}

export function logout(): Promise<null> {
  // 与刷新共用同一把跨标签锁：登出会等待在途刷新结束，再删除服务端最新 token
  return withAuthLock(() => post<null>('/auth/logout'));
}

export function fetchMe(): Promise<UserProfile> {
  return get<UserProfile>('/auth/me');
}

export interface PasswordResetRequestResult {
  accepted: true;
}

export interface ResetTokenVerifyResult {
  valid: boolean;
  expiresAt?: string;
}

export interface ResetPasswordPayload {
  token: string;
  password: string;
}

export function requestPasswordReset(email: string): Promise<PasswordResetRequestResult> {
  return post<PasswordResetRequestResult>('/auth/password/forgot', { email });
}

export function verifyResetToken(token: string): Promise<ResetTokenVerifyResult> {
  // 该接口是页面初始化的状态查询，失败由页面内联渲染，不触发全局提示
  return post<ResetTokenVerifyResult>('/auth/password/verify', { token }, { silent: true });
}

export function resetPassword(payload: ResetPasswordPayload): Promise<{ reset: true }> {
  return post<{ reset: true }>('/auth/password/reset', payload);
}
