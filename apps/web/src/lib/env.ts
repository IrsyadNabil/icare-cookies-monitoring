/**
 * Base path API yang dipakai browser. Semua request lewat proxy same-origin
 * `/api/*` (lihat rewrites di next.config.ts) agar cookie sesi tetap terkirim
 * walaupun web dan API berada di domain berbeda.
 */
export function getApiBaseUrl(): string {
  return '/api';
}
