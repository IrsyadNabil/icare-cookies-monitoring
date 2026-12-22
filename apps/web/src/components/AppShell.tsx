'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { PERAN_LABELS } from '@cookies/shared';
import { Bell, LogOut, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  AuthGuard,
  useLogoutMutation,
  useSessionQuery,
} from '@/features/auth';
import { fetchNotifications, type InAppNotification } from '@/lib/api';

const NAV_ITEMS = [
  { href: '/', label: 'Beranda' },
  { href: '/perlengkapan', label: 'Perlengkapan' },
  { href: '/produk-keluar', label: 'Produk keluar' },
  { href: '/laporan', label: 'Laporan' },
];

function toKedaluwarsaText(text: string): string {
  return text
    .replaceAll('Mendekati expired', 'Mendekati kedaluwarsa')
    .replaceAll('mendekati expired', 'mendekati kedaluwarsa')
    .replaceAll('Expired', 'Kedaluwarsa')
    .replaceAll('expired', 'kedaluwarsa')
    .replaceAll('(FEFO)', '(Jual lebih dulu)');
}

export function AppShell({
  children,
  modeBadge,
}: {
  children: React.ReactNode;
  modeBadge?: 'demo' | 'database';
}) {
  return (
    <AuthGuard>
      <AppShellContent modeBadge={modeBadge}>{children}</AppShellContent>
    </AuthGuard>
  );
}

function AppShellContent({
  children,
  modeBadge,
}: {
  children: React.ReactNode;
  modeBadge?: 'demo' | 'database';
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: user } = useSessionQuery();
  const logoutMutation = useLogoutMutation();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const loadNotifications = async () => {
    setNotifLoading(true);
    setNotifError(null);
    try {
      const res = await fetchNotifications();
      setNotifications(res.items);
    } catch (err) {
      setNotifError(
        err instanceof Error ? err.message : 'Gagal memuat notifikasi.',
      );
    } finally {
      setNotifLoading(false);
    }
  };

  useEffect(() => {
    void loadNotifications();
  }, [pathname]);

  useEffect(() => {
    if (!notifOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [notifOpen]);

  return (
    <div className="min-h-screen bg-white text-[#1D1D1F] pb-20 md:pb-12">
      <header className="sticky top-0 z-30 border-b border-[#E5E5E7] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-2 sm:px-6">
          <div className="flex items-center gap-8 min-w-0">
            <Link href="/" className="flex items-center gap-3 min-w-0 py-1.5">
              <Image
                src="/images/logo-kementan.svg"
                alt="Logo Kementerian Pertanian Republik Indonesia"
                width={36}
                height={36}
                className="h-9 w-9 shrink-0 object-contain"
              />
              <div className="min-w-0">
                <p className="truncate text-[16px] font-bold tracking-tight text-[#1D1D1F]">
                  iCare BRMP
                </p>
                <p className="truncate text-[14px] text-[#6E6E73]">
                  Kementerian Pertanian RI
                </p>
              </div>
            </Link>

            <nav
              aria-label="Navigasi utama"
              className="hidden items-center gap-2 md:flex"
            >
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex min-h-[44px] items-center rounded-lg px-4 text-[16px] transition-colors ${
                      active
                        ? 'font-semibold text-[#1D1D1F] bg-[#F5F5F7]'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {modeBadge === 'demo' && (
              <span className="hidden text-[14px] text-[#6E6E73] sm:inline-block">
                Data contoh
              </span>
            )}

            {user && (
              <div className="hidden items-center gap-2 lg:flex">
                <span className="max-w-[140px] truncate text-[15px] font-medium text-[#1D1D1F]">
                  {user.nama}
                </span>
                <Badge>{PERAN_LABELS[user.peran]}</Badge>
              </div>
            )}

            <div className="relative" ref={popoverRef}>
              <button
                type="button"
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  if (next) void loadNotifications();
                }}
                aria-expanded={notifOpen}
                aria-label={`Notifikasi (${notifications.length} peringatan)`}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-lg border border-[#E5E5E7] bg-white px-3 text-[#1D1D1F] hover:bg-[#F5F5F7]"
              >
                <Bell className="h-5 w-5" aria-hidden="true" />
                {notifications.length > 0 && (
                  <span className="text-[14px] font-semibold tabular-nums text-[#1D1D1F]">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="Daftar notifikasi"
                  className="fixed inset-x-4 top-[64px] z-50 rounded-lg border border-[#E5E5E7] bg-white sm:absolute sm:inset-x-auto sm:right-0 sm:top-14 sm:w-[400px]"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#E5E5E7] px-4 py-3">
                    <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                      Notifikasi
                    </h2>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Tutup panel notifikasi"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>

                  {notifLoading ? (
                    <p className="px-4 py-6 text-center text-[16px] text-[#6E6E73]">
                      Memuat notifikasi...
                    </p>
                  ) : notifError ? (
                    <div className="p-4 text-[14px] text-[#B91C1C]">
                      <p>{notifError}</p>
                      <button
                        type="button"
                        onClick={() => void loadNotifications()}
                        className="mt-2 min-h-[44px] font-semibold text-[#1D1D1F] underline"
                      >
                        Coba lagi
                      </button>
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="px-4 py-6 text-center text-[#6E6E73]">
                      <p className="text-[16px] font-medium text-[#1D1D1F]">
                        Semua stok dan batch aman
                      </p>
                      <p className="mt-1 text-[14px]">
                        Belum ada peringatan saat ini.
                      </p>
                    </div>
                  ) : (
                    <ul className="max-h-[60vh] divide-y divide-[#E5E5E7] overflow-y-auto">
                      {notifications.map((n) => (
                        <li key={n.id}>
                          <Link
                            href={n.targetPath}
                            onClick={() => setNotifOpen(false)}
                            className="block px-4 py-4 hover:bg-[#F5F5F7]"
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="text-[16px] font-medium text-[#1D1D1F]">
                                {toKedaluwarsaText(n.judul)}
                              </p>
                              <span
                                className={`shrink-0 text-[14px] font-semibold ${
                                  n.level === 'kritis'
                                    ? 'text-[#B91C1C]'
                                    : 'text-[#92400E]'
                                }`}
                              >
                                {n.level === 'kritis'
                                  ? 'Kedaluwarsa'
                                  : 'Peringatan'}
                              </span>
                            </div>
                            <p className="mt-1 text-[14px] text-[#6E6E73]">
                              {toKedaluwarsaText(n.pesan)}
                            </p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={logoutMutation.isPending}
              onClick={() => {
                logoutMutation.mutate(undefined, {
                  onSettled: () => {
                    router.replace('/login');
                  },
                });
              }}
              aria-label="Keluar dari akun"
              className="px-3 sm:px-4"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Keluar</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">{children}</main>

      <nav
        aria-label="Navigasi bawah ponsel"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E5E7] bg-white px-4 py-2 md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-2 gap-2">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-[44px] items-center justify-center rounded-lg text-[16px] ${
                  active
                    ? 'bg-[#1D1D1F] font-semibold text-white'
                    : 'border border-[#E5E5E7] bg-white font-medium text-[#1D1D1F]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
