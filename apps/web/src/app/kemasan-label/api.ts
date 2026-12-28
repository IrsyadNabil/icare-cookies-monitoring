import { apiFetch } from '@/lib/api-client';

// Semua komunikasi ke backend untuk halaman Kemasan & Label ada di sini.
const BASE_URL = '/api/kemasan-label';

// Ambil data
export function ambilData<T>(path: string): Promise<T> {
  return apiFetch<T>(path, { baseUrl: BASE_URL });
}

// Kirim data baru / ubah / hapus
// @deprecated Header `x-user-role` dipertahankan sementara untuk kompatibilitas
// dengan endpoint KemasanLabelController yang belum memakai @CurrentUser().
export function kirimData<T = unknown>(
  path: string,
  role: string,
  data: object,
  method: 'POST' | 'PATCH' | 'DELETE' = 'POST',
): Promise<T> {
  return apiFetch<T>(path, {
    baseUrl: BASE_URL,
    method,
    headers: { 'x-user-role': role },
    body: JSON.stringify(data),
    allowEmpty: method === 'DELETE',
  });
}

export async function hapusData(path: string, role: string): Promise<void> {
  await apiFetch<void>(path, {
    baseUrl: BASE_URL,
    method: 'DELETE',
    headers: { 'x-user-role': role },
    allowEmpty: true,
  });
}

export function hariIni() {
  return new Date().toLocaleDateString('en-CA');
}
