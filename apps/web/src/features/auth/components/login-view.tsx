'use client';

import { useEffect } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useSessionQuery } from '../hooks/use-auth';
import { LoginForm } from './login-form';

export function LoginView() {
  const router = useRouter();
  const { data: user, isLoading } = useSessionQuery();

  useEffect(() => {
    if (!isLoading && user) {
      router.replace('/');
    }
  }, [isLoading, router, user]);

  if (isLoading || user) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-[#F6F8F6] px-4">
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-[#E6ECE8] bg-white px-8 py-10 text-center shadow-sm">
          <Loader2
            className="h-6 w-6 animate-spin text-[#1F5E3F]"
            aria-hidden="true"
          />
          <p className="text-[16px] text-[#5B6B63]">
            {user ? 'Mengarahkan ke beranda...' : 'Memeriksa sesi masuk...'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-dvh w-full grid-cols-1 lg:grid-cols-2">
      {/* Panel Visual Desktop (>= 1024px): Foto Pertanian Full-Bleed + Overlay Hijau di Depannya */}
      <section
        aria-label="Informasi aplikasi MAIZSTOCK"
        className="relative hidden flex-col justify-between overflow-hidden bg-[#123326] px-8 py-8 text-white lg:flex xl:px-14 xl:py-10"
      >
        {/* Foto pertanian memenuhi seluruh ruang hijau */}
        <Image
          src="/images/pertanian-hero.jpg"
          alt="Lahan pertanian terasering hijau Indonesia pada pagi hari"
          fill
          priority
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="object-cover object-center"
        />

        {/* Lapisan overlay warna hijau di depan foto (warna foto tetap terlihat, teks tetap tajam) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[#123326]/45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0E2B1F]/80 via-[#123326]/30 to-[#0B2218]/92"
        />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center gap-3.5">
          <Image
            src="/images/logo-maizstock.svg"
            alt="Logo MAIZSTOCK"
            width={48}
            height={48}
            priority
            className="h-12 w-12 shrink-0 rounded-2xl bg-[#175E3E] shadow-lg ring-1 ring-white/40"
          />
          <div className="flex flex-col justify-center drop-shadow-sm">
            <p className="text-[19px] font-bold leading-none tracking-[0.06em] text-white">
              MAIZSTOCK
            </p>
            <p className="mt-1.5 text-[13px] font-medium leading-none text-[#DCEEE3]">
              Smart Inventory &amp; Production
            </p>
          </div>
        </div>

        {/* Headline & Footer di bagian bawah agar foto pertanian tampil lega */}
        <div className="relative z-10 space-y-8">
          <div className="max-w-lg space-y-3 drop-shadow-sm">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#CFE7D8]">
              From Raw Materials to Quality Products
            </p>
            <h2 className="text-[34px] font-bold leading-[1.15] tracking-tight text-white xl:text-[42px]">
              Dari bahan baku terkontrol menuju produk berkualitas.
            </h2>
            <p className="max-w-md text-[16px] leading-relaxed text-[#E6F3EB]">
              Sistem digital pengelolaan bahan baku, produksi, dan persediaan
              produk jadi cookies Maizie.
            </p>
          </div>

          <div className="border-t border-white/25 pt-5">
            <p className="text-[14px] font-medium text-[#D9ECE0]">
              ICARE Pasuruan · Koperasi Jagung Jaya Abadi
            </p>
          </div>
        </div>
      </section>

      {/* Kolom Kanan (Desktop) + Header Banner Responsif (Mobile & Tablet) */}
      <div className="flex min-h-dvh flex-col bg-[#F6F8F6] lg:justify-center">
        {/* Banner Responsif Mobile & Tablet (< 1024px) */}
        <section
          aria-label="Identitas MAIZSTOCK"
          className="relative overflow-hidden bg-[#123326] px-5 pb-16 pt-7 text-white sm:px-8 sm:pb-20 sm:pt-9 lg:hidden"
        >
          <Image
            src="/images/pertanian-hero.jpg"
            alt="Lahan pertanian hijau Indonesia"
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[#123326]/45"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0E2B1F]/75 via-[#123326]/45 to-[#0B2218]/90"
          />

          <div className="relative z-10 mx-auto max-w-[440px] drop-shadow-sm">
            <div className="flex items-center gap-3">
              <Image
                src="/images/logo-maizstock.svg"
                alt="Logo MAIZSTOCK"
                width={44}
                height={44}
                priority
                className="h-11 w-11 shrink-0 rounded-xl bg-[#175E3E] shadow-md ring-1 ring-white/30"
              />
              <div className="flex flex-col justify-center">
                <p className="text-[17px] font-bold leading-none tracking-[0.06em] text-white">
                  MAIZSTOCK
                </p>
                <p className="mt-1 text-[12.5px] font-medium leading-none text-[#DCEEE3]">
                  Smart Inventory &amp; Production
                </p>
              </div>
            </div>

            <h2 className="mt-5 text-[24px] font-bold leading-snug tracking-tight text-white sm:text-[28px]">
              Dari bahan baku terkontrol menuju produk berkualitas.
            </h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-[#E6F3EB] sm:text-[16px]">
              Pengelolaan bahan baku, produksi, dan persediaan cookies Maizie.
            </p>
          </div>
        </section>

        {/* Area Kartu Login */}
        <div className="relative z-10 -mt-8 flex flex-1 flex-col items-center justify-start px-4 pb-10 sm:px-6 lg:mt-0 lg:flex-none lg:justify-center lg:px-10 lg:py-12">
          <div className="w-full max-w-[440px] rounded-3xl border border-[#E4EBE6] bg-white p-6 shadow-[0_14px_40px_rgba(18,51,38,0.08)] sm:p-9 lg:shadow-[0_14px_40px_rgba(18,51,38,0.06)]">
            <div className="mb-7">
              <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[#12261D] sm:text-[32px]">
                Selamat datang
              </h1>
              <p className="mt-2 text-[16px] leading-relaxed text-[#5B6B63]">
                Masuk ke ruang kerja MAIZSTOCK.
              </p>
            </div>

            <LoginForm />
          </div>

          <p className="mt-6 text-center text-[14px] text-[#6C7D74] lg:hidden">
            ICARE Pasuruan · Koperasi Jagung Jaya Abadi
          </p>
        </div>
      </div>
    </div>
  );
}
