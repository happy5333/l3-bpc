import { del, get, patch, post } from '@/api/http';
import type { BudgetCycle, CycleOption } from '@/types/system';

export interface CycleListQuery {
  status?: string;
  year?: number;
}

export interface CreateCyclePayload {
  code: string;
  name: string;
  startDate: string;
  endDate: string;
}

export interface UpdateCyclePayload {
  code?: string;
  name: string;
  startDate: string;
  endDate: string;
}

export function listCycles(query: CycleListQuery = {}): Promise<{ items: BudgetCycle[]; total: number }> {
  return get<{ items: BudgetCycle[]; total: number }>('/system/budget-cycles', { params: query });
}

export function listCycleOptions(): Promise<{ items: CycleOption[] }> {
  return get<{ items: CycleOption[] }>('/system/budget-cycles/options');
}

export function createCycle(payload: CreateCyclePayload): Promise<BudgetCycle> {
  return post<BudgetCycle>('/system/budget-cycles', payload);
}

export function updateCycle(
  id: number | string,
  payload: UpdateCyclePayload,
): Promise<BudgetCycle> {
  return patch<BudgetCycle>(`/system/budget-cycles/${id}`, payload);
}

export function updateCycleStatus(id: number | string, status: string): Promise<BudgetCycle> {
  return post<BudgetCycle>(`/system/budget-cycles/${id}/status`, { status });
}

export function setCurrentCycle(id: number | string, isCurrent: boolean): Promise<BudgetCycle> {
  return post<BudgetCycle>(`/system/budget-cycles/${id}/current`, { isCurrent });
}

export function deleteCycle(id: number | string): Promise<null> {
  return del<null>(`/system/budget-cycles/${id}`);
}
