'use client';

import { useEffect } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useSessionQuery } from '../hooks/use-auth';
import { LoginForm } from './login-form';

function getSafeRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return '/';
  }
  if (raw.startsWith('/login')) {
    return '/';
  }
  return raw;
}

export function LoginView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const safeRedirect = getSafeRedirect(searchParams.get('redirect'));
  const { data: user, isLoading } = useSessionQuery();

  useEffect(() => {
    if (!isLoading && user) {
      router.replace(safeRedirect);
    }
  }, [isLoading, router, safeRedirect, user]);

  if (user) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-[#F6F8F6] px-4">
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-[#E6ECE8] bg-white px-8 py-10 text-center shadow-sm">
          <Loader2
            className="h-6 w-6 animate-spin text-[#1F5E3F]"
            aria-hidden="true"
          />
          <p className="text-[16px] text-[#5B6B63]">
            Mengarahkan ke beranda...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-dvh w-full grid-cols-1 lg:grid-cols-2">
      {/* Panel Visual Desktop (>= 1024px): Foto Pertanian Full-Bleed + Overlay Hijau di Depannya */}
      <section
        aria-label="Informasi aplikasi iCare BRMP"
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
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/95 p-1.5 shadow-md ring-1 ring-white/40">
            <Image
              src="/images/logo-kementan.svg"
              alt="Logo Kementerian Pertanian Republik Indonesia"
              width={36}
              height={36}
              priority
              className="h-9 w-9 object-contain"
            />
          </div>
          <div className="drop-shadow-sm">
            <p className="text-[18px] font-bold leading-tight tracking-tight text-white">
              iCare BRMP
            </p>
            <p className="text-[14px] leading-tight text-[#E3F2E8]">
              Kementerian Pertanian RI
            </p>
          </div>
        </div>

        {/* Headline & Footer di bagian bawah agar foto pertanian tampil lega */}
        <div className="relative z-10 space-y-8">
          <div className="max-w-lg space-y-3 drop-shadow-sm">
            <h2 className="text-[34px] font-bold leading-[1.15] tracking-tight text-white xl:text-[42px]">
              Dari lahan pertanian ke produksi terukur.
            </h2>
            <p className="max-w-md text-[16px] leading-relaxed text-[#E6F3EB]">
              Pantau persediaan bahan, proses produksi, dan distribusi hasil
              pertanian secara rapi dalam satu ruang kerja.
            </p>
          </div>

          <div className="border-t border-white/25 pt-5">
            <p className="text-[14px] font-medium text-[#D9ECE0]">
              iCare BRMP · Badan Perakitan dan Modernisasi Pertanian
            </p>
          </div>
        </div>
      </section>

      {/* Kolom Kanan (Desktop) + Header Banner Responsif (Mobile & Tablet) */}
      <div className="flex min-h-dvh flex-col bg-[#F6F8F6] lg:justify-center">
        {/* Banner Responsif Mobile & Tablet (< 1024px) */}
        <section
          aria-label="Identitas iCare BRMP"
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
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/95 p-1.5 shadow-sm ring-1 ring-white/40">
                <Image
                  src="/images/logo-kementan.svg"
                  alt="Logo Kementerian Pertanian Republik Indonesia"
                  width={32}
                  height={32}
                  priority
                  className="h-8 w-8 object-contain"
                />
              </div>
              <div>
                <p className="text-[17px] font-bold leading-tight text-white">
                  iCare BRMP
                </p>
                <p className="text-[14px] leading-tight text-[#E3F2E8]">
                  Kementerian Pertanian RI
                </p>
              </div>
            </div>

            <h2 className="mt-5 text-[24px] font-bold leading-snug tracking-tight text-white sm:text-[28px]">
              Dari lahan pertanian ke produksi terukur.
            </h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-[#E6F3EB] sm:text-[16px]">
              Pantau persediaan, produksi, dan distribusi dalam satu tempat.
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
                Masuk ke ruang kerja monitoring iCare BRMP.
              </p>
            </div>

            <LoginForm redirectTo={safeRedirect} />
          </div>

          <p className="mt-6 text-center text-[14px] text-[#6C7D74] lg:hidden">
            iCare BRMP · Badan Perakitan dan Modernisasi Pertanian
          </p>
        </div>
      </div>
    </div>
  );
}
