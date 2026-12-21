import { del, get, patch, post } from '@/api/http';
import type { OrganizationNode, OrganizationType } from '@/types/system';

export interface OrganizationTreeResult {
  items: OrganizationNode[];
  total: number;
  matchedTotal?: number;
}

export interface CreateOrganizationPayload {
  parentId?: number | null;
  code: string;
  name: string;
  type: OrganizationType;
  leaderUserId?: number | null;
  sortOrder?: number;
}

export interface UpdateOrganizationPayload {
  name?: string;
  leaderUserId?: number | null;
  sortOrder?: number;
}

export function fetchOrganizationTree(keyword?: string): Promise<OrganizationTreeResult> {
  return get<OrganizationTreeResult>('/system/organizations/tree', {
    params: keyword ? { keyword } : undefined,
  });
}

export function createOrganization(payload: CreateOrganizationPayload): Promise<OrganizationNode> {
  return post<OrganizationNode>('/system/organizations', payload);
}

export function updateOrganization(
  id: number | string,
  payload: UpdateOrganizationPayload,
): Promise<OrganizationNode> {
  return patch<OrganizationNode>(`/system/organizations/${id}`, payload);
}

export function moveOrganization(
  id: number | string,
  parentId: number | null,
): Promise<OrganizationNode> {
  return post<OrganizationNode>(`/system/organizations/${id}/move`, { parentId });
}

export function updateOrganizationStatus(
  id: number | string,
  status: string,
): Promise<OrganizationNode> {
  return post<OrganizationNode>(`/system/organizations/${id}/status`, { status });
}

export function deleteOrganization(id: number | string): Promise<null> {
  return del<null>(`/system/organizations/${id}`);
}
