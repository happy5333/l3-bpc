import { del, get, post, put } from '@/api/http';
import type {
  BudgetSubItem,
  EntityStatus,
  PageResult,
  SubItemFillMode,
  SubItemUnit,
} from '@/types/system';

export interface SubItemListQuery {
  lineTemplateId: number | string;
  page?: number;
  pageSize?: number;
  keyword?: string;
  status?: 'all' | EntityStatus;
}

export interface CreateSubItemPayload {
  lineTemplateId: number | string;
  code: string;
  name: string;
  unit: SubItemUnit;
  fillMode: SubItemFillMode;
  dims?: string[];
  standardId?: number | null;
  required?: boolean;
  inTotal?: boolean;
  sortOrder?: number;
  description?: string;
}

export interface UpdateSubItemPayload {
  name?: string;
  unit?: SubItemUnit;
  fillMode?: SubItemFillMode;
  dims?: string[] | null;
  standardId?: number | null;
  required?: boolean;
  inTotal?: boolean;
  sortOrder?: number;
  description?: string | null;
}

export function listSubItems(query: SubItemListQuery): Promise<PageResult<BudgetSubItem>> {
  return get<PageResult<BudgetSubItem>>('/master/sub-items', { params: query });
}

export function getSubItem(id: number | string): Promise<BudgetSubItem> {
  return get<BudgetSubItem>(`/master/sub-items/${id}`);
}

export function createSubItem(payload: CreateSubItemPayload): Promise<BudgetSubItem> {
  return post<BudgetSubItem>('/master/sub-items', payload);
}

export function updateSubItem(
  id: number | string,
  payload: UpdateSubItemPayload,
): Promise<BudgetSubItem> {
  return put<BudgetSubItem>(`/master/sub-items/${id}`, payload);
}

export function updateSubItemStatus(
  id: number | string,
  status: EntityStatus,
): Promise<BudgetSubItem> {
  return post<BudgetSubItem>(`/master/sub-items/${id}/status`, { status });
}

export function deleteSubItem(id: number | string): Promise<{ id: number }> {
  return del<{ id: number }>(`/master/sub-items/${id}`);
}
