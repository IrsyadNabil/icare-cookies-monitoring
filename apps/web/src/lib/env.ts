const DEV_DEFAULT_API_URL = 'http://localhost:3001';

/**
 * Mengembalikan base URL backend API tanpa trailing slash.
 * - Jika `NEXT_PUBLIC_API_URL` diset, nilai tersebut selalu digunakan.
 * - Pada development, fallback eksplisit ke `http://localhost:3001`.
 * - Pada production, konfigurasi wajib tersedia dan menghasilkan error jelas jika kosong.
 */
export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (configured) {
    return configured;
  }

  if (process.env.NODE_ENV !== 'production') {
    return DEV_DEFAULT_API_URL;
  }

  throw new Error(
    'Konfigurasi NEXT_PUBLIC_API_URL belum diatur. Hubungi administrator sistem untuk mengatur alamat server API.',
  );
}
