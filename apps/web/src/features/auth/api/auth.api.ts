import type { AuthUser, LoginInput } from '@cookies/shared';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:3001';

export class AuthApiError extends Error {
  readonly status: number;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(
    message: string,
    status: number,
    fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

interface ErrorPayload {
  message?: string | string[];
  errors?: Record<string, string[]>;
}

async function parseErrorResponse(res: Response): Promise<AuthApiError> {
  let message = `Permintaan gagal (${res.status})`;
  let fieldErrors: Record<string, string[]> | undefined;

  try {
    const body = (await res.json()) as ErrorPayload;
    if (typeof body?.message === 'string') {
      message = body.message;
    } else if (Array.isArray(body?.message) && body.message.length > 0) {
      message = body.message.join(', ');
    }
    if (body?.errors && typeof body.errors === 'object') {
      fieldErrors = body.errors;
    }
  } catch {
    // Abaikan body non-JSON
  }

  return new AuthApiError(message, res.status, fieldErrors);
}

export async function loginApi(
  payload: LoginInput,
): Promise<{ message: string; user: AuthUser }> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  return (await res.json()) as { message: string; user: AuthUser };
}

export async function logoutApi(): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/auth/logout`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  return (await res.json()) as { message: string };
}

export async function getMeApi(): Promise<AuthUser | null> {
  const res = await fetch(`${API_BASE}/auth/me`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });

  if (res.status === 401) {
    return null;
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  const body = (await res.json()) as { user: AuthUser };
  return body.user;
}
