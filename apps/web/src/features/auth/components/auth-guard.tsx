'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { PERAN_LABELS, type PeranType } from '@cookies/shared';
import { AlertCircle, Loader2, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useSessionQuery } from '../hooks/use-auth';

interface AuthGuardProps {
  children: React.ReactNode;
  allowedRoles?: PeranType[];
}

export function AuthGuard({ children, allowedRoles }: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: user, isLoading, isError, refetch } = useSessionQuery();

  useEffect(() => {
    if (!isLoading && !isError && user === null) {
      const target = pathname && pathname !== '/login' ? pathname : '/';
      router.replace(`/login?redirect=${encodeURIComponent(target)}`);
    }
  }, [isError, isLoading, pathname, router, user]);

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F5F5F7] px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2
            className="h-7 w-7 animate-spin text-[#1D1D1F]"
            aria-hidden="true"
          />
          <p className="text-[16px] text-[#6E6E73]">Memeriksa sesi masuk...</p>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F5F5F7] px-4 py-8">
        <Card className="w-full max-w-md">
          <CardHeader>
            <div className="mb-1 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF2F2] text-[#991B1B]">
              <AlertCircle className="h-6 w-6" aria-hidden="true" />
            </div>
            <CardTitle>Tidak Dapat Terhubung</CardTitle>
            <CardDescription>
              Server API belum merespons. Pastikan server API sedang berjalan
              lalu coba lagi.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <Button
              type="button"
              onClick={() => {
                void refetch();
              }}
              className="flex-1"
            >
              Coba lagi
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => router.replace('/login')}
              className="flex-1"
            >
              Ke halaman login
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F5F5F7] px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2
            className="h-7 w-7 animate-spin text-[#1D1D1F]"
            aria-hidden="true"
          />
          <p className="text-[16px] text-[#6E6E73]">
            Mengarahkan ke halaman masuk...
          </p>
        </div>
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.peran)) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F5F5F7] px-4 py-8">
        <Card className="w-full max-w-md">
          <CardHeader>
            <div className="mb-1 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF2F2] text-[#991B1B]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <CardTitle>Akses Dibatasi</CardTitle>
            <CardDescription>
              Peran Anda ({PERAN_LABELS[user.peran]}) tidak memiliki hak akses
              untuk membuka halaman ini.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              type="button"
              onClick={() => router.replace('/')}
              className="w-full"
            >
              Kembali ke Beranda
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
