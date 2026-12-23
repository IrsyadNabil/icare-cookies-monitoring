'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { PERAN_LABELS, type PeranType } from '@cookies/shared';
import {
  ArrowUpRight,
  Bell,
  Box,
  FileBarChart2,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Package,
  Plus,
  Search,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AuthGuard,
  useLogoutMutation,
  useSessionQuery,
} from '@/features/auth';
import { fetchNotifications, type InAppNotification } from '@/lib/api';

interface NavItem {
  href: string;
  label: string;
  mobileLabel: string;
  icon: LucideIcon;
  roles: PeranType[];
}

const ALL_ROLES: PeranType[] = ['ADMIN', 'OPERATOR', 'PENGURUS', 'PEMBINA'];
const PRODUCTION_ROLES: PeranType[] = ['ADMIN', 'OPERATOR', 'PENGURUS'];
const REPORT_ROLES: PeranType[] = ['ADMIN', 'PENGURUS', 'PEMBINA'];

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Beranda',
    mobileLabel: 'Beranda',
    icon: LayoutDashboard,
    roles: ALL_ROLES,
  },
  {
    href: '/batches',
    label: 'Batch Produksi',
    mobileLabel: 'Batch',
    icon: Layers,
    roles: ALL_ROLES,
  },
  {
    href: '/perlengkapan',
    label: 'Perlengkapan',
    mobileLabel: 'Stok',
    icon: Wrench,
    roles: ALL_ROLES,
  },
  {
    href: '/produk-keluar',
    label: 'Produk Keluar',
    mobileLabel: 'Keluar',
    icon: Box,
    roles: PRODUCTION_ROLES,
  },
  {
    href: '/laporan',
    label: 'Laporan',
    mobileLabel: 'Laporan',
    icon: FileBarChart2,
    roles: REPORT_ROLES,
  },
  {
    href: '/produk',
    label: 'Master Produk',
    mobileLabel: 'Produk',
    icon: Package,
    roles: ['ADMIN'],
  },
];

function isNavActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  if (href === '/batches') {
    return pathname.startsWith('/batches') || pathname.startsWith('/batch/');
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function toKedaluwarsaText(text: string): string {
  return text
    .replaceAll('Mendekati expired', 'Mendekati kedaluwarsa')
    .replaceAll('mendekati expired', 'mendekati kedaluwarsa')
    .replaceAll('Expired', 'Kedaluwarsa')
    .replaceAll('expired', 'kedaluwarsa')
    .replaceAll('(FEFO)', '(Jual lebih dulu)');
}

const READ_NOTIF_STORAGE_KEY = 'icare_read_notif_ids';

type StockTabTarget = 'bahan' | 'produk' | 'perlengkapan' | 'kemasan' | 'label';

// Map each in-app notification to the matching dashboard tab (and optional status filter)
function resolveNotificationTarget(n: InAppNotification): {
  tab: StockTabTarget;
  status?: string;
} {
  if (n.kategori === 'batch_expired') {
    return { tab: 'produk', status: 'Expired' };
  }
  if (n.kategori === 'batch_mendekati_expired') {
    return { tab: 'produk', status: 'Mendekati expired' };
  }
  if (n.kategori === 'bahan_kedaluwarsa') {
    return { tab: 'bahan' };
  }
  if (n.kategori === 'stok_menipis') {
    const msg = n.pesan.trim().toLowerCase();
    if (msg.startsWith('kemasan')) return { tab: 'kemasan' };
    if (msg.startsWith('label')) return { tab: 'label' };
    if (msg.startsWith('perlengkapan')) return { tab: 'perlengkapan' };
    return { tab: 'bahan' };
  }
  return { tab: 'bahan' };
}

function getInitials(nama: string): string {
  const parts = nama.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AppShell({
  children,
  modeBadge,
  allowedRoles,
}: {
  children: React.ReactNode;
  modeBadge?: 'demo' | 'database';
  allowedRoles?: PeranType[];
}) {
  return (
    <AuthGuard allowedRoles={allowedRoles}>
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

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(READ_NOTIF_STORAGE_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (
        Array.isArray(parsed) &&
        parsed.every((item) => typeof item === 'string')
      ) {
        setReadNotifIds(parsed);
      }
    } catch {
      // Ignore storage errors (e.g. private browsing restrictions)
    }
  }, []);

  const persistReadIds = (nextIds: string[]) => {
    setReadNotifIds(nextIds);
    try {
      window.localStorage.setItem(
        READ_NOTIF_STORAGE_KEY,
        JSON.stringify(nextIds),
      );
    } catch {
      // Ignore storage errors
    }
  };

  const readSet = useMemo(() => new Set(readNotifIds), [readNotifIds]);
  const unreadCount = useMemo(
    () => notifications.filter((n) => !readSet.has(n.id)).length,
    [notifications, readSet],
  );

  const markNotifRead = (id: string) => {
    if (readSet.has(id)) return;
    persistReadIds([...readNotifIds, id]);
  };

  const markAllNotifsRead = () => {
    const merged = Array.from(
      new Set([...readNotifIds, ...notifications.map((n) => n.id)]),
    );
    persistReadIds(merged);
  };

  const handleNotificationClick = (n: InAppNotification) => {
    markNotifRead(n.id);
    setNotifOpen(false);
    const target = resolveNotificationTarget(n);
    const params = new URLSearchParams({ tab: target.tab });
    if (target.status) params.set('status', target.status);
    const url = `/?${params.toString()}#stok-utama`;

    if (pathname === '/') {
      window.history.replaceState(null, '', url);
      window.dispatchEvent(
        new CustomEvent('icare:open-stock-tab', {
          detail: { tab: target.tab, status: target.status ?? 'semua' },
        }),
      );
    } else {
      router.push(url);
    }
  };

  const visibleNavItems = useMemo(() => {
    if (!user) return NAV_ITEMS;
    return NAV_ITEMS.filter((item) => item.roles.includes(user.peran));
  }, [user]);

  const mobileBottomItems = useMemo(
    () => visibleNavItems.slice(0, 4),
    [visibleNavItems],
  );

  const canCreateBatch = Boolean(
    user && PRODUCTION_ROLES.includes(user.peran),
  );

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
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!notifOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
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

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      router.push('/batches');
      return;
    }
    const upper = q.toUpperCase();
    if (upper.startsWith('CKJ-')) {
      router.push(`/batches/${encodeURIComponent(upper)}`);
      return;
    }
    if (q.toLowerCase().includes('produk') && user?.peran === 'ADMIN') {
      router.push('/produk');
      return;
    }
    if (q.toLowerCase().includes('perlengkapan')) {
      router.push('/perlengkapan');
      return;
    }
    if (
      q.toLowerCase().includes('laporan') &&
      user &&
      REPORT_ROLES.includes(user.peran)
    ) {
      router.push('/laporan');
      return;
    }
    router.push('/batches');
  }

  function handleLogout() {
    logoutMutation.mutate(undefined, {
      onSettled: () => {
        router.replace('/login');
      },
    });
  }

  return (
    <div className="min-h-screen bg-[#F4F6F5] text-[#1D1D1F]">
      {/* Overlay sidebar mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-zinc-900/30 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Kiri (Desktop fixed, Mobile slide-over) */}
      <aside
        aria-label="Navigasi samping"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col justify-between border-r border-zinc-200/80 bg-white transition-transform duration-200 lg:w-64 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col overflow-y-auto">
          {/* Brand iCare BRMP + Logo Kementerian Pertanian RI */}
          <div className="flex items-center justify-between gap-2 px-5 py-4">
            <Link href="/" className="flex min-w-0 items-center gap-3 py-1">
              <Image
                src="/images/logo-kementan.svg"
                alt="Logo Kementerian Pertanian Republik Indonesia"
                width={38}
                height={38}
                className="h-9 w-9 shrink-0 object-contain"
              />
              <span className="min-w-0">
                <span className="block truncate text-[17px] font-bold tracking-tight text-[#1D1D1F]">
                  iCare BRMP
                </span>
                <span className="block truncate text-[14px] text-[#6E6E73]">
                  Kementerian Pertanian RI
                </span>
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Tutup menu"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100 lg:hidden"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Menu sesuai hak akses peran */}
          <div className="mt-2 px-3">
            <p className="px-3 pb-2 text-[13px] font-semibold uppercase tracking-wider text-zinc-500">
              Menu
            </p>
            <nav aria-label="Navigasi utama" className="space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 text-[16px] font-medium transition ${
                      active
                        ? 'bg-emerald-50/90 font-semibold text-[#115E3B]'
                        : 'text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900'
                    }`}
                  >
                    {active && (
                      <span
                        className="absolute bottom-2.5 left-0 top-2.5 w-1 rounded-r-full bg-[#155E3E]"
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      className={`h-5 w-5 shrink-0 ${
                        active ? 'text-[#155E3E]' : 'text-zinc-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Bagian bawah sidebar: Catat Produksi (khusus peran produksi) + Info akun & Keluar untuk mobile */}
        <div className="space-y-3 border-t border-zinc-100 p-4">
          {canCreateBatch && (
            <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B3D26] via-[#0F5132] to-[#198754] p-4 text-white">
              <p className="text-[16px] font-semibold leading-snug">
                Catat Batch Harian
              </p>
              <p className="mt-1 text-[14px] leading-snug text-emerald-100/95">
                Input hasil produksi &amp; material dalam satu layar.
              </p>
              <Link
                href="/batches/baru"
                className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-white px-4 text-[16px] font-semibold text-[#0F5132] transition hover:bg-emerald-50"
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
                Catat Produksi
              </Link>
            </div>
          )}

          {user && (
            <div className="rounded-2xl border border-zinc-200/80 bg-[#F4F6F5] p-3 lg:hidden">
              <p className="truncate text-[16px] font-semibold text-[#1D1D1F]">
                {user.nama}
              </p>
              <p className="mt-0.5 text-[14px] text-[#6E6E73]">
                {PERAN_LABELS[user.peran]}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={logoutMutation.isPending}
                onClick={handleLogout}
                className="mt-3 w-full"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Keluar
              </Button>
            </div>
          )}
        </div>
      </aside>

      {/* Area Konten Utama */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Topbar */}
        <header className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Buka menu navigasi"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>

              <form
                onSubmit={handleSearchSubmit}
                className="relative hidden w-full max-w-sm sm:block"
              >
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kode batch (mis. CKJ-261116-01)..."
                  aria-label="Cari kode batch"
                  className="min-h-[44px] w-full rounded-full border border-zinc-200/80 bg-[#F4F6F5] pl-10 pr-4 text-[16px] text-zinc-900 placeholder:text-zinc-500 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </form>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {modeBadge === 'demo' && (
                <span className="hidden rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[14px] font-medium text-amber-800 sm:inline-flex">
                  Data contoh
                </span>
              )}

              {/* Tombol Notifikasi */}
              <div className="relative" ref={popoverRef}>
                <button
                  type="button"
                  onClick={() => {
                    const next = !notifOpen;
                    setNotifOpen(next);
                    if (next) void loadNotifications();
                  }}
                  aria-expanded={notifOpen}
                  aria-label={
                    unreadCount > 0
                      ? `Notifikasi (${unreadCount} belum dibaca)`
                      : 'Notifikasi'
                  }
                  className="relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 transition hover:bg-emerald-50 hover:text-emerald-800"
                >
                  <Bell className="h-5 w-5" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#155E3E] px-1.5 py-0.5 text-[12px] font-bold leading-none text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div
                    role="dialog"
                    aria-label="Daftar notifikasi"
                    className="fixed inset-x-4 top-[68px] z-50 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-13 sm:w-[400px]"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 px-4 py-3">
                      <h2 className="text-[16px] font-semibold text-zinc-900">
                        Notifikasi
                      </h2>
                      <div className="flex items-center gap-1">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={markAllNotifsRead}
                            className="min-h-[44px] cursor-pointer rounded-full px-2.5 text-xs font-semibold text-[#155E3E] hover:bg-emerald-50"
                          >
                            Tandai dibaca semua
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          aria-label="Tutup panel notifikasi"
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100"
                        >
                          <X className="h-5 w-5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {notifLoading ? (
                      <p className="px-4 py-6 text-center text-[16px] text-zinc-500">
                        Memuat notifikasi...
                      </p>
                    ) : notifError ? (
                      <div className="p-4 text-[16px] text-rose-700">
                        <p>{notifError}</p>
                        <button
                          type="button"
                          onClick={() => void loadNotifications()}
                          className="mt-2 min-h-[44px] font-semibold text-emerald-800 underline"
                        >
                          Coba lagi
                        </button>
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-zinc-500">
                        <p className="text-[16px] font-semibold text-zinc-900">
                          Semua stok dan batch aman
                        </p>
                        <p className="mt-1 text-[14px]">
                          Belum ada peringatan saat ini.
                        </p>
                      </div>
                    ) : (
                      <ul className="max-h-[60vh] divide-y divide-zinc-100 overflow-y-auto">
                        {notifications.map((n) => {
                          const isUnread = !readSet.has(n.id);
                          return (
                            <li key={n.id}>
                              <button
                                type="button"
                                onClick={() => handleNotificationClick(n)}
                                className={`flex w-full cursor-pointer items-start justify-between gap-3 px-4 py-4 text-left transition hover:bg-emerald-50/50 ${
                                  isUnread ? 'bg-emerald-50/35' : 'bg-white'
                                }`}
                              >
                                <div className="flex min-w-0 items-start gap-2.5">
                                  {isUnread && (
                                    <span
                                      aria-hidden="true"
                                      className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#155E3E]"
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <p
                                      className={`text-[15px] leading-snug ${
                                        isUnread
                                          ? 'font-semibold text-zinc-900'
                                          : 'font-medium text-zinc-600'
                                      }`}
                                    >
                                      {toKedaluwarsaText(n.judul)}
                                    </p>
                                    <p
                                      className={`mt-1 text-[13px] leading-relaxed ${
                                        isUnread
                                          ? 'text-zinc-600'
                                          : 'text-zinc-500'
                                      }`}
                                    >
                                      {toKedaluwarsaText(n.pesan)}
                                    </p>
                                  </div>
                                </div>
                                <ArrowUpRight className="mt-0.5 h-5 w-5 shrink-0 text-zinc-400" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Profil pengguna aktif & peran */}
              {user && (
                <div className="hidden items-center gap-2.5 rounded-full border border-zinc-200/80 bg-[#F4F6F5] py-1 pl-1.5 pr-3 sm:flex">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#155E3E] text-[13px] font-bold text-white">
                    {getInitials(user.nama)}
                  </span>
                  <div className="max-w-[140px] leading-tight">
                    <p className="truncate text-[14px] font-semibold text-zinc-900">
                      {user.nama}
                    </p>
                    <p className="truncate text-[12px] text-zinc-600">
                      {PERAN_LABELS[user.peran]}
                    </p>
                  </div>
                </div>
              )}

              {/* Badge peran ringkas di layar medium/desktop atau tombol Keluar */}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={logoutMutation.isPending}
                onClick={handleLogout}
                aria-label="Keluar dari akun"
                className="px-3 sm:px-4"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Keluar</span>
              </Button>
            </div>
          </div>
        </header>

        {/* Konten halaman */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 sm:py-7 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Bottom Navigation Mobile (menyesuaikan hak akses peran) */}
      <nav
        aria-label="Navigasi bawah ponsel"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200/80 bg-white/95 px-2 py-1.5 backdrop-blur-xs md:hidden"
      >
        <div
          className="mx-auto grid max-w-md gap-1"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, mobileBottomItems.length)}, minmax(0, 1fr))`,
          }}
        >
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[13px] font-medium transition ${
                  active
                    ? 'bg-emerald-50 font-semibold text-[#155E3E]'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="truncate">{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
