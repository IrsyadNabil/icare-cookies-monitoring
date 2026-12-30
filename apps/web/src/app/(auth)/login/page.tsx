import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Loader2 } from 'lucide-react';
import { LoginView } from '@/features/auth';

export const metadata: Metadata = {
  title: 'Masuk | MAIZSTOCK',
  description:
    'Masuk ke MAIZSTOCK — Sistem Digital Pengelolaan Bahan Baku dan Produksi Cookies Maizie.',
};

function LoginFallback() {
  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-[#F6F8F6] px-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <Loader2
          className="h-6 w-6 animate-spin text-[#1F5E3F]"
          aria-hidden="true"
        />
        <p className="text-[16px] text-[#5B6B63]">Memuat halaman masuk...</p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginView />
    </Suspense>
  );
}
