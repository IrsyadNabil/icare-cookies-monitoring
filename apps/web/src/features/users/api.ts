import type {
  CreateUserInput,
  ManagedUser,
  UpdateUserInput,
  UserActivityLog,
} from '@cookies/shared';
import { apiFetch } from '@/lib/api-client';

export function fetchUsers(params?: {
  search?: string;
  peran?: string;
}): Promise<ManagedUser[]> {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  if (params?.peran && params.peran !== 'SEMUA') qs.set('peran', params.peran);
  const query = qs.toString();
  return apiFetch<ManagedUser[]>(`/users${query ? `?${query}` : ''}`);
}

export function fetchUserLogs(): Promise<UserActivityLog[]> {
  return apiFetch<UserActivityLog[]>('/users/logs');
}

export function createUserApi(payload: CreateUserInput): Promise<ManagedUser> {
  return apiFetch<ManagedUser>('/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateUserApi(
  id: number,
  payload: UpdateUserInput,
): Promise<ManagedUser> {
  return apiFetch<ManagedUser>(`/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteUserApi(
  id: number,
): Promise<{ id: number; deleted: true }> {
  return apiFetch<{ id: number; deleted: true }>(`/users/${id}`, {
    method: 'DELETE',
  });
}
