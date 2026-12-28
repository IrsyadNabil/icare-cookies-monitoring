import type { AuthUser, LoginInput } from '@cookies/shared';
import { ApiError, apiFetch } from '@/lib/api-client';

export { ApiError as AuthApiError };

export function loginApi(
  payload: LoginInput,
): Promise<{ message: string; user: AuthUser }> {
  return apiFetch<{ message: string; user: AuthUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function logoutApi(): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/logout', {
    method: 'POST',
  });
}

export async function getMeApi(): Promise<AuthUser | null> {
  const body = await apiFetch<{ user: AuthUser } | null>('/auth/me', {
    method: 'GET',
    returnNullOnStatuses: [401],
  });
  return body ? body.user : null;
}
