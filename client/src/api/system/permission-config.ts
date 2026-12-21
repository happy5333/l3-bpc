import { get } from '@/api/http';
import type {
  DimensionSummary,
  DimensionValue,
  PermissionCatalog,
  RolePermissionConfig,
  SavePermissionConfigPayload,
  SavePermissionConfigResult,
} from '@/types/system';
import { put } from '@/api/http';

export interface DimensionValueQuery {
  page?: number;
  pageSize?: number;
}

export function fetchPermissionCatalog(): Promise<PermissionCatalog> {
  return get<PermissionCatalog>('/system/permission-catalog');
}

export function listDimensions(keyword?: string): Promise<{ dimensions: DimensionSummary[] }> {
  return get<{ dimensions: DimensionSummary[] }>('/system/dimensions', {
    params: keyword ? { keyword } : undefined,
  });
}

export function listDimensionValues(
  dimensionCode: string,
  query: DimensionValueQuery = {},
): Promise<{ dimensionCode: string; items: DimensionValue[]; page: number; pageSize: number; total: number }> {
  return get(`/system/dimensions/${dimensionCode}/values`, { params: query });
}

export function fetchRoleConfig(roleId: number | string): Promise<RolePermissionConfig> {
  return get<RolePermissionConfig>(`/system/roles/${roleId}/permission-config`);
}

export function saveRoleConfig(
  roleId: number | string,
  payload: SavePermissionConfigPayload,
): Promise<SavePermissionConfigResult> {
  return put<SavePermissionConfigResult>(`/system/roles/${roleId}/permission-config`, payload);
}
