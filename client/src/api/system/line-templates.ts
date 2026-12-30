import { get, patch, post } from '@/api/http';
import type { BudgetLineTemplate, BudgetLineTemplateType, EntityStatus, PageResult } from '@/types/system';

export interface LineTemplateListQuery {
  page?: number;
  pageSize?: number;
  keyword?: string;
  status?: 'all' | EntityStatus;
  budgetType?: 'all' | BudgetLineTemplateType;
}

export interface CreateLineTemplatePayload {
  code: string;
  name: string;
  budgetType: BudgetLineTemplateType;
  subjectCode?: string;
  description?: string;
  sortOrder?: number;
  enableSub?: boolean;
}

export interface UpdateLineTemplatePayload {
  name?: string;
  subjectCode?: string | null;
  description?: string | null;
  sortOrder?: number;
  enableSub?: boolean;
}

export function listLineTemplates(
  query: LineTemplateListQuery = {},
): Promise<PageResult<BudgetLineTemplate>> {
  return get<PageResult<BudgetLineTemplate>>('/master/line-templates', { params: query });
}

export function getLineTemplate(id: number | string): Promise<BudgetLineTemplate> {
  return get<BudgetLineTemplate>(`/master/line-templates/${id}`);
}

export function createLineTemplate(payload: CreateLineTemplatePayload): Promise<BudgetLineTemplate> {
  return post<BudgetLineTemplate>('/master/line-templates', payload);
}

export function updateLineTemplate(
  id: number | string,
  payload: UpdateLineTemplatePayload,
): Promise<BudgetLineTemplate> {
  return patch<BudgetLineTemplate>(`/master/line-templates/${id}`, payload);
}

export function updateLineTemplateStatus(
  id: number | string,
  status: EntityStatus,
): Promise<BudgetLineTemplate> {
  return post<BudgetLineTemplate>(`/master/line-templates/${id}/status`, { status });
}
