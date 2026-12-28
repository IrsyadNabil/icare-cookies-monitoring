import { apiFetch } from '@/lib/api-client';
import { getTodayJakartaIso } from '@/lib/utils';

// Semua komunikasi ke backend untuk halaman Kemasan & Label ada di sini.
const BASE_URL = '/api/kemasan-label';

// Ambil data
export function ambilData<T>(path: string): Promise<T> {
  return apiFetch<T>(path, { baseUrl: BASE_URL });
}

// Kirim data baru / ubah / hapus (identitas & peran dibaca backend dari session cookie)
export function kirimData<T = unknown>(
  path: string,
  data: object,
  method: 'POST' | 'PATCH' | 'DELETE' = 'POST',
): Promise<T> {
  return apiFetch<T>(path, {
    baseUrl: BASE_URL,
    method,
    body: JSON.stringify(data),
    allowEmpty: method === 'DELETE',
  });
}

export async function hapusData(path: string): Promise<void> {
  await apiFetch<void>(path, {
    baseUrl: BASE_URL,
    method: 'DELETE',
    allowEmpty: true,
  });
}

export function hariIni() {
  return getTodayJakartaIso();
}
