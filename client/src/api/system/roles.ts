import { del, get, patch, post } from '@/api/http';
import type { PageResult, SystemRole } from '@/types/system';

export interface RoleListQuery {
  keyword?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

export interface CreateRolePayload {
  code: string;
  name: string;
  description?: string;
}

export interface UpdateRolePayload {
  name?: string;
  description?: string;
  status?: string;
}

export function listRoles(query: RoleListQuery): Promise<PageResult<SystemRole>> {
  return get<PageResult<SystemRole>>('/system/roles', { params: query });
}

export function createRole(payload: CreateRolePayload): Promise<SystemRole> {
  return post<SystemRole>('/system/roles', payload);
}

export function updateRole(id: number | string, payload: UpdateRolePayload): Promise<SystemRole> {
  return patch<SystemRole>(`/system/roles/${id}`, payload);
}

export function deleteRole(id: number | string): Promise<null> {
  return del<null>(`/system/roles/${id}`);
}
