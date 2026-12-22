'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  Bell,
  Box,
  Cookie,
  FileBarChart2,
  LayoutDashboard,
  Layers,
  Menu,
  Package,
  Plus,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { fetchNotifications, type InAppNotification } from '@/lib/api';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/batches', label: 'Batch Produksi', icon: Layers },
  { href: '/produk', label: 'Master Produk', icon: Package },
  { href: '/perlengkapan', label: 'Perlengkapan', icon: Wrench },
  { href: '/produk-keluar', label: 'Produk Keluar', icon: Box },
  { href: '/laporan', label: 'Laporan', icon: FileBarChart2 },
];

const MOBILE_BOTTOM_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/batches', label: 'Batch', icon: Layers },
  { href: '/produk', label: 'Produk', icon: Package },
  { href: '/produk-keluar', label: 'Keluar', icon: Box },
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

export function AppShell({
  children,
  modeBadge,
}: {
  children: React.ReactNode;
  modeBadge?: 'demo' | 'database';
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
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
    if (q.toLowerCase().includes('produk')) {
      router.push('/produk');
      return;
    }
    if (q.toLowerCase().includes('perlengkapan')) {
      router.push('/perlengkapan');
      return;
    }
    if (q.toLowerCase().includes('laporan')) {
      router.push('/laporan');
      return;
    }
    router.push('/batches');
  }

  return (
    <div className="min-h-screen bg-[#F4F6F5] text-zinc-900">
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
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col justify-between border-r border-zinc-200/80 bg-white transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col">
          {/* Brand */}
          <div className="flex items-center justify-between px-5 py-5">
            <Link href="/" className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0F5132] to-[#198754] text-white">
                <Cookie className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[17px] font-bold tracking-tight text-zinc-900">
                  CookiesJagung
                </span>
                <span className="block truncate text-xs text-zinc-500">
                  KWT Dahlia Indah
                </span>
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Tutup menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 lg:hidden"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Menu */}
          <div className="mt-2 px-3">
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Menu
            </p>
            <nav aria-label="Navigasi utama" className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 text-[15px] font-medium transition ${
                      active
                        ? 'bg-emerald-50/90 text-[#115E3B] font-semibold'
                        : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
                    }`}
                  >
                    {active && (
                      <span
                        className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-[#155E3E]"
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      className={`h-5 w-5 shrink-0 ${
                        active ? 'text-[#155E3E]' : 'text-zinc-400'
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

        {/* Kartu Aksi Cepat di bawah sidebar (terinspirasi kartu gelap hijau di referensi) */}
        <div className="p-4">
          <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B3D26] via-[#0F5132] to-[#198754] p-4 text-white">
            <p className="text-sm font-semibold leading-snug">
              Catat Batch Harian
            </p>
            <p className="mt-1 text-xs text-emerald-100/90">
              Input hasil produksi & material dalam satu layar.
            </p>
            <Link
              href="/batches/baru"
              className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-[#0F5132] transition hover:bg-emerald-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Catat Produksi
            </Link>
          </div>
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
                  className="min-h-[42px] w-full rounded-full border border-zinc-200/80 bg-[#F4F6F5] pl-10 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </form>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              {modeBadge === 'demo' && (
                <span className="hidden rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 sm:inline-flex">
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
                  aria-label={`Notifikasi (${notifications.length} peringatan)`}
                  className="relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 transition hover:bg-emerald-50 hover:text-emerald-800"
                >
                  <Bell className="h-5 w-5" aria-hidden="true" />
                  {notifications.length > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#155E3E] px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                      {notifications.length}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div
                    role="dialog"
                    aria-label="Daftar notifikasi"
                    className="fixed inset-x-4 top-[68px] z-50 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-13 sm:w-[390px]"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 px-4 py-3">
                      <h2 className="text-base font-semibold text-zinc-900">
                        Notifikasi
                      </h2>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        aria-label="Tutup panel notifikasi"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    {notifLoading ? (
                      <p className="px-4 py-6 text-center text-sm text-zinc-500">
                        Memuat notifikasi...
                      </p>
                    ) : notifError ? (
                      <div className="p-4 text-sm text-rose-700">
                        <p>{notifError}</p>
                        <button
                          type="button"
                          onClick={() => void loadNotifications()}
                          className="mt-2 font-semibold text-emerald-800 underline"
                        >
                          Coba lagi
                        </button>
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-zinc-500">
                        <p className="text-sm font-semibold text-zinc-900">
                          Semua stok dan batch aman
                        </p>
                        <p className="mt-1 text-xs">
                          Belum ada peringatan saat ini.
                        </p>
                      </div>
                    ) : (
                      <ul className="max-h-[60vh] divide-y divide-zinc-100 overflow-y-auto">
                        {notifications.map((n) => (
                          <li key={n.id}>
                            <Link
                              href={n.targetPath}
                              onClick={() => setNotifOpen(false)}
                              className="flex items-start justify-between gap-3 px-4 py-3.5 hover:bg-emerald-50/40"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-zinc-900">
                                  {toKedaluwarsaText(n.judul)}
                                </p>
                                <p className="mt-0.5 text-xs text-zinc-600">
                                  {toKedaluwarsaText(n.pesan)}
                                </p>
                              </div>
                              <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Profil / Mitra */}
              <div className="hidden items-center gap-2.5 rounded-full border border-zinc-200/80 bg-[#F4F6F5] py-1 pl-1.5 pr-3.5 sm:flex">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-700 text-xs font-bold text-white">
                  KJ
                </span>
                <div className="leading-tight">
                  <p className="text-xs font-semibold text-zinc-900">
                    KWT Dahlia Indah
                  </p>
                  <p className="text-[11px] text-zinc-500">ICARE BRMP</p>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Konten halaman */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 sm:py-7 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Bottom Navigation Mobile */}
      <nav
        aria-label="Navigasi bawah ponsel"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200/80 bg-white/95 px-2 py-1.5 backdrop-blur-xs md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
          {MOBILE_BOTTOM_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-medium transition ${
                  active
                    ? 'bg-emerald-50 font-semibold text-[#155E3E]'
                    : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
