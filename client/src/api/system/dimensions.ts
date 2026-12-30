import { del, get, patch, post } from '@/api/http';
import type { BudgetDimension, BudgetDimensionMember, EntityStatus, PageResult } from '@/types/system';

export interface DimensionListQuery {
  keyword?: string;
}

export interface DimensionListResult {
  items: BudgetDimension[];
  total: number;
}

export interface CreateDimensionPayload {
  code: string;
  name: string;
  hasLevel?: boolean;
  note?: string | null;
  sortOrder?: number;
}

export interface MemberListQuery {
  page?: number;
  pageSize?: number;
  keyword?: string;
  status?: 'all' | EntityStatus;
}

export interface CreateMemberPayload {
  memberCode: string;
  memberName: string;
  parentId?: number | null;
  status?: EntityStatus;
  sortOrder?: number;
}

export interface UpdateMemberPayload {
  memberName?: string;
  parentId?: number | null;
  status?: EntityStatus;
  sortOrder?: number;
}

export function listDimensions(query?: DimensionListQuery): Promise<DimensionListResult> {
  return get<DimensionListResult>('/master/dimensions', { params: query });
}

export function createDimension(payload: CreateDimensionPayload): Promise<BudgetDimension> {
  return post<BudgetDimension>('/master/dimensions', payload);
}

export function listDimensionMembers(
  dimensionId: number | string,
  query?: MemberListQuery,
): Promise<PageResult<BudgetDimensionMember>> {
  return get<PageResult<BudgetDimensionMember>>(`/master/dimensions/${dimensionId}/members`, {
    params: query,
  });
}

export function createDimensionMember(
  dimensionId: number | string,
  payload: CreateMemberPayload,
): Promise<BudgetDimensionMember> {
  return post<BudgetDimensionMember>(`/master/dimensions/${dimensionId}/members`, payload);
}

export function updateDimensionMember(
  dimensionId: number | string,
  memberId: number | string,
  payload: UpdateMemberPayload,
): Promise<BudgetDimensionMember> {
  return patch<BudgetDimensionMember>(
    `/master/dimensions/${dimensionId}/members/${memberId}`,
    payload,
  );
}

export function updateDimensionMemberStatus(
  dimensionId: number | string,
  memberId: number | string,
  status: EntityStatus,
): Promise<BudgetDimensionMember> {
  return post<BudgetDimensionMember>(
    `/master/dimensions/${dimensionId}/members/${memberId}/status`,
    { status },
  );
}

export function deleteDimensionMember(
  dimensionId: number | string,
  memberId: number | string,
): Promise<{ id: number }> {
  return del<{ id: number }>(`/master/dimensions/${dimensionId}/members/${memberId}`);
}
