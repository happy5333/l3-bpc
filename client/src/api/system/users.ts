import { get, patch, post, put } from '@/api/http';
import type { PageResult, SystemUser } from '@/types/system';

export interface UserListQuery {
  keyword?: string;
  status?: string;
  roleId?: number;
  organizationId?: number;
  includeSubtree?: boolean;
  page?: number;
  pageSize?: number;
}

export interface CreateUserPayload {
  email: string;
  displayName: string;
  password: string;
  organizationId?: number | null;
  status?: string;
  roleIds: number[];
}

export interface UpdateUserPayload {
  displayName?: string;
  organizationId?: number | null;
  status?: string;
}

export interface ResetPasswordPayload {
  password: string;
  confirmPassword: string;
  operatorPassword: string;
}

export function listUsers(query: UserListQuery): Promise<PageResult<SystemUser>> {
  return get<PageResult<SystemUser>>('/system/users', { params: query });
}

export function getUser(id: number | string): Promise<SystemUser> {
  return get<SystemUser>(`/system/users/${id}`);
}

export function createUser(payload: CreateUserPayload): Promise<SystemUser> {
  return post<SystemUser>('/system/users', payload);
}

export function updateUser(id: number | string, payload: UpdateUserPayload): Promise<SystemUser> {
  return patch<SystemUser>(`/system/users/${id}`, payload);
}

export function assignUserRoles(id: number | string, roleIds: number[]): Promise<SystemUser> {
  return put<SystemUser>(`/system/users/${id}/roles`, { roleIds });
}

export function resetUserPassword(
  id: number | string,
  payload: ResetPasswordPayload,
): Promise<null> {
  return post<null>(`/system/users/${id}/password-reset`, payload);
}
