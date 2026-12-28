import { getApiBaseUrl } from './env';

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors?: Record<string, string[]>;
  readonly isNetworkError: boolean;

  constructor(
    message: string,
    options: {
      status?: number;
      fieldErrors?: Record<string, string[]>;
      isNetworkError?: boolean;
    } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status ?? 0;
    this.fieldErrors = options.fieldErrors;
    this.isNetworkError = options.isNetworkError ?? false;
  }
}

interface ErrorPayload {
  message?: string | string[];
  errors?: Record<string, string[]>;
}

function defaultMessageForStatus(status: number): string {
  if (status === 401) {
    return 'Sesi Anda telah berakhir. Silakan masuk kembali.';
  }
  if (status === 403) {
    return 'Anda tidak memiliki izin untuk melakukan tindakan ini.';
  }
  if (status === 404) {
    return 'Data yang diminta tidak ditemukan.';
  }
  if (status >= 500) {
    return 'Terjadi gangguan pada server. Silakan coba beberapa saat lagi.';
  }
  return `Permintaan gagal (${status}).`;
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  // Hindari membocorkan detail exception internal server (5xx) ke pengguna.
  if (res.status >= 500) {
    return new ApiError(defaultMessageForStatus(res.status), {
      status: res.status,
    });
  }

  let message = defaultMessageForStatus(res.status);
  let fieldErrors: Record<string, string[]> | undefined;

  try {
    const body = (await res.json()) as ErrorPayload;
    if (typeof body?.message === 'string' && body.message.trim()) {
      message = body.message;
    } else if (Array.isArray(body?.message) && body.message.length > 0) {
      message = body.message.join(', ');
    }
    if (body?.errors && typeof body.errors === 'object') {
      fieldErrors = body.errors;
    }
  } catch {
    // Abaikan body non-JSON dan gunakan pesan default berdasarkan status HTTP.
  }

  return new ApiError(message, { status: res.status, fieldErrors });
}

export interface ApiFetchOptions extends RequestInit {
  /** Izinkan 204 No Content / response kosong mengembalikan `undefined`. */
  allowEmpty?: boolean;
  /** Kembalikan `null` untuk status tertentu (mis. 401 pada `/auth/me`). */
  returnNullOnStatuses?: number[];
}

const REQUEST_TIMEOUT_MS = 30_000;

const unauthorizedListeners = new Set<() => void>();

/** Dipanggil saat request (selain login) ditolak karena sesi berakhir. */
export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const {
    allowEmpty = false,
    returnNullOnStatuses,
    headers: customHeaders,
    ...init
  } = options;

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${getApiBaseUrl()}${normalizedPath}`;

  const headers = new Headers(customHeaders);
  if (
    init.body !== undefined &&
    !(init.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  // Batalkan request yang terlalu lama, tanpa mengabaikan signal dari pemanggil.
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  const abortFromCaller = () => controller.abort();
  if (init.signal?.aborted) abortFromCaller();
  init.signal?.addEventListener('abort', abortFromCaller, { once: true });

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      credentials: 'include',
      cache: 'no-store',
      headers,
    });

    if (returnNullOnStatuses?.includes(res.status)) {
      return null as T;
    }

    if (!res.ok) {
      if (res.status === 401 && normalizedPath !== '/auth/login') {
        unauthorizedListeners.forEach((listener) => listener());
      }
      throw await parseErrorResponse(res);
    }

    if (allowEmpty || res.status === 204) {
      const text = await res.text();
      if (!text.trim()) {
        return undefined as T;
      }
      return JSON.parse(text) as T;
    }

    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (timedOut) {
      throw new ApiError(
        'Server terlalu lama merespons. Periksa dulu apakah data sudah tersimpan sebelum mencoba lagi.',
        { isNetworkError: true },
      );
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (err instanceof SyntaxError) {
      throw new ApiError('Respons server tidak dapat dibaca. Silakan coba lagi.');
    }
    throw new ApiError(
      'Tidak dapat terhubung ke server API. Periksa koneksi atau pastikan server sedang berjalan.',
      { isNetworkError: true },
    );
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', abortFromCaller);
  }
}
