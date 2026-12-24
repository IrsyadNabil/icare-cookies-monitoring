// Semua komunikasi ke backend untuk halaman Kemasan & Label ada di sini.
const BASE_URL = '/api/kemasan-label';

// Ambil data
export async function ambilData<T>(path: string): Promise<T> {
  const res = await fetch(BASE_URL + path, { cache: 'no-store' });
  if (!res.ok) throw new Error('Gagal mengambil data. Pastikan API sudah jalan.');
  return res.json();
}

// Kirim data baru
export async function kirimData(
  path: string,
  role: string,
  data: object,
  method: 'POST' | 'PATCH' | 'DELETE' = 'POST',
) {
  const res = await fetch(BASE_URL + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-user-role': role },
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw new Error(error?.message ?? 'Gagal menyimpan data.');
  }

  return res.json();
}

export async function hapusData(path: string, role: string) {
  const res = await fetch(BASE_URL + path, {
    method: 'DELETE',
    headers: { 'x-user-role': role },
  });

  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw new Error(error?.message ?? 'Gagal menghapus data.');
  }
}

export function hariIni() {
  return new Date().toLocaleDateString('en-CA');
}