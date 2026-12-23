// Semua komunikasi ke backend untuk halaman Kemasan & Label ada di sini.
const BASE_URL = '/api/kemasan-label';

// Ambil data
export async function ambilData<T>(path: string): Promise<T> {
  const res = await fetch(BASE_URL + path, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Gagal mengambil data. Pastikan API sudah jalan.');
  return res.json();
}

// Kirim data baru
export async function kirimData(path: string, role: string, data: object) {
  void role;
  const res = await fetch(BASE_URL + path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw new Error(error?.message ?? 'Gagal menyimpan data.');
  }
}

export function hariIni() {
  return new Date().toLocaleDateString('en-CA');
}