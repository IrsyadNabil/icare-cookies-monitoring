'use client';

import { useEffect } from 'react';

// Menangkap error tak terduga saat halaman ditampilkan
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center p-6 text-[#172B27]">
      <div role="alert" className="w-full max-w-md rounded-2xl border border-[#E1E8E4] bg-white p-8 text-center">
        <h1 className="text-2xl font-bold">Halaman gagal ditampilkan</h1>
        <p className="mt-2 text-base text-[#556B65]">
          Coba muat lagi. Kalau tadi sedang menyimpan, periksa dulu datanya sebelum mengisi ulang.
        </p>
        {error.digest && <p className="mt-2 text-sm text-[#556B65]">Kode error: {error.digest}</p>}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <a href="/" className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#172B27]/25 text-base font-semibold">
            Ke Beranda
          </a>
          <button type="button" onClick={reset} className="min-h-[44px] rounded-xl bg-[#075B46] text-base font-semibold text-white hover:bg-[#07966D]">
            Coba lagi
          </button>
        </div>
      </div>
    </main>
  );
}
