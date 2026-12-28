import type {
  CreateUserInput,
  ManagedUser,
  UpdateUserInput,
  UserActivityLog,
} from '@cookies/shared';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ||
  'http://localhost:3001';

async function requestUsers<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    let message = `Permintaan gagal (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.message === 'string') {
        message = body.message;
      } else if (Array.isArray(body?.message)) {
        message = body.message.join(', ');
      }
    } catch {
      // ignore non-JSON body
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export function fetchUsers(params?: {
  search?: string;
  peran?: string;
}): Promise<ManagedUser[]> {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  if (params?.peran && params.peran !== 'SEMUA') qs.set('peran', params.peran);
  const query = qs.toString();
  return requestUsers<ManagedUser[]>(`/users${query ? `?${query}` : ''}`);
}

export function fetchUserLogs(): Promise<UserActivityLog[]> {
  return requestUsers<UserActivityLog[]>('/users/logs');
}

export function createUserApi(payload: CreateUserInput): Promise<ManagedUser> {
  return requestUsers<ManagedUser>('/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateUserApi(
  id: number,
  payload: UpdateUserInput,
): Promise<ManagedUser> {
  return requestUsers<ManagedUser>(`/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteUserApi(
  id: number,
): Promise<{ id: number; deleted: true }> {
  return requestUsers<{ id: number; deleted: true }>(`/users/${id}`, {
    method: 'DELETE',
  });
}
