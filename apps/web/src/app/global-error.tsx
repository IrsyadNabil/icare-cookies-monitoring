'use client';

import './globals.css';

// Dipakai kalau layout utama sendiri yang error, jadi harus punya <html> dan <body>
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="id">
      <body className="flex min-h-screen items-center justify-center bg-[#f6f8f6] p-6 text-[#172B27]">
        <div role="alert" className="text-center">
          <h1 className="text-2xl font-bold">Aplikasi gagal dimuat</h1>
          <button type="button" onClick={reset} className="mt-4 min-h-[44px] rounded-xl bg-[#075B46] px-6 text-base font-semibold text-white">
            Coba lagi
          </button>
        </div>
      </body>
    </html>
  );
}
