'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { PERAN_LABELS, type PeranType } from '@cookies/shared';
import {
  ArrowUpRight,
  Bell,
  FileBarChart2,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Package,
  Search,
  ShoppingBag,
  Tags,
  Users,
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
import {
  fetchDashboard,
  fetchNotifications,
  type InAppNotification,
} from '@/lib/api';

interface NavItem {
  href: string;
  label: string;
  mobileLabel: string;
  icon: LucideIcon;
  roles: PeranType[];
}

const ALL_ROLES: PeranType[] = ['ADMIN', 'OPERATOR', 'PENGURUS', 'PEMBINA'];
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
    href: '/bahan-baku',
    label: 'Bahan Baku',
    mobileLabel: 'Bahan',
    icon: Package,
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
    mobileLabel: 'Perlengkapan',
    icon: Wrench,
    roles: ALL_ROLES,
  },
  {
    href: '/kemasan-label',
    label: 'Kemasan & Label',
    mobileLabel: 'Kemasan',
    icon: Tags,
    roles: ALL_ROLES,
  },
  {
    href: '/produk',
    label: 'Produk',
    mobileLabel: 'Produk',
    icon: ShoppingBag,
    roles: ALL_ROLES,
  },
  {
    href: '/laporan',
    label: 'Laporan',
    mobileLabel: 'Laporan',
    icon: FileBarChart2,
    roles: REPORT_ROLES,
  },
  {
    href: '/akun',
    label: 'Kelola Akun',
    mobileLabel: 'Akun',
    icon: Users,
    roles: ['ADMIN'],
  },
];

const MOBILE_BOTTOM_HREFS = [
  '/',
  '/bahan-baku',
  '/batches',
  '/produk',
  '/kemasan-label',
  '/perlengkapan',
] as const;

function isNavActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  if (href === '/batches') {
    return pathname.startsWith('/batches') || pathname.startsWith('/batch/');
  }
  if (href === '/produk') {
    return pathname.startsWith('/produk');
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

type SearchCategory =
  | 'Batch'
  | 'Bahan'
  | 'Kemasan'
  | 'Label'
  | 'Perlengkapan'
  | 'Menu';

interface GlobalSearchItem {
  id: string;
  label: string;
  category: SearchCategory;
  keywords: string;
  href: string;
  moduleSearch?: {
    path: '/bahan-baku' | '/kemasan-label' | '/perlengkapan';
    eventName: string;
    query: string;
  };
  exactCode?: string;
}

const SEARCH_CATEGORY_ORDER: readonly SearchCategory[] = [
  'Batch',
  'Bahan',
  'Kemasan',
  'Label',
  'Perlengkapan',
  'Menu',
];

const MAX_RESULTS_PER_CATEGORY = 3;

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
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeSearchIndex, setActiveSearchIndex] = useState(-1);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);
  const popoverRef = useRef<HTMLDivElement>(null);
  const desktopSearchRef = useRef<HTMLDivElement>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  // Prefetch dashboard summary in background (cached 60s) so global search suggestions appear instantly
  const { data: searchIndexData } = useQuery({
    queryKey: ['dashboard-global-search'],
    queryFn: () => fetchDashboard(),
    staleTime: 60_000,
    enabled: Boolean(user),
  });

  const {
    data: notifData,
    isLoading: notifLoading,
    error: notifQueryError,
    refetch: refetchNotifications,
  } = useQuery({
    queryKey: ['dashboard-notifications'],
    queryFn: fetchNotifications,
    staleTime: 30_000,
    enabled: Boolean(user),
  });

  const notifications = useMemo(() => notifData?.items ?? [], [notifData]);
  const notifError = notifQueryError
    ? notifQueryError instanceof Error
      ? notifQueryError.message
      : 'Gagal memuat notifikasi.'
    : null;

  const readNotifStorageKey = user
    ? `${READ_NOTIF_STORAGE_KEY}_${user.id}`
    : null;

  useEffect(() => {
    if (!readNotifStorageKey) {
      setReadNotifIds([]);
      return;
    }
    try {
      const raw = window.localStorage.getItem(readNotifStorageKey);
      if (!raw) {
        setReadNotifIds([]);
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      if (
        Array.isArray(parsed) &&
        parsed.every((item) => typeof item === 'string')
      ) {
        setReadNotifIds(parsed);
      } else {
        setReadNotifIds([]);
      }
    } catch {
      setReadNotifIds([]);
    }
  }, [readNotifStorageKey]);

  const persistReadIds = (nextIds: string[]) => {
    setReadNotifIds(nextIds);
    if (!readNotifStorageKey) return;
    try {
      window.localStorage.setItem(
        readNotifStorageKey,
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

  const mobileBottomItems = useMemo(() => {
    const byHref = new Map(visibleNavItems.map((item) => [item.href, item]));
    return MOBILE_BOTTOM_HREFS.map((href) => byHref.get(href)).filter(
      (item): item is NavItem => Boolean(item),
    );
  }, [visibleNavItems]);

  // Build unified global search index across all stock categories and visible menus (O(n))
  const globalSearchCatalog = useMemo<GlobalSearchItem[]>(() => {
    const items: GlobalSearchItem[] = [];

    if (searchIndexData) {
      for (const b of searchIndexData.produkBatch) {
        items.push({
          id: `batch-${b.kode_batch}`,
          label: `${b.kode_batch} · ${b.nama_produk}`,
          category: 'Batch',
          keywords: `${b.kode_batch} ${b.nama_produk} ${b.kode_produk} batch produk`.toLowerCase(),
          href: `/batches/${encodeURIComponent(b.kode_batch)}`,
          exactCode: b.kode_batch.toUpperCase(),
        });
      }

      for (const item of searchIndexData.bahanBaku) {
        items.push({
          id: `bahan-${item.kode}`,
          label: item.nama,
          category: 'Bahan',
          keywords: `${item.nama} ${item.kode} bahan baku`.toLowerCase(),
          href: `/bahan-baku?search=${encodeURIComponent(item.nama)}`,
          moduleSearch: {
            path: '/bahan-baku',
            eventName: 'icare:bahan-baku-search',
            query: item.nama,
          },
        });
      }

      for (const item of searchIndexData.kemasan) {
        items.push({
          id: `kemasan-${item.kode}`,
          label: item.nama,
          category: 'Kemasan',
          keywords: `${item.nama} ${item.kode} kemasan`.toLowerCase(),
          href: `/kemasan-label?search=${encodeURIComponent(item.nama)}`,
          moduleSearch: {
            path: '/kemasan-label',
            eventName: 'icare:kemasan-label-search',
            query: item.nama,
          },
        });
      }

      for (const item of searchIndexData.label) {
        items.push({
          id: `label-${item.kode}`,
          label: item.nama,
          category: 'Label',
          keywords: `${item.nama} ${item.kode} label`.toLowerCase(),
          href: `/kemasan-label?search=${encodeURIComponent(item.nama)}`,
          moduleSearch: {
            path: '/kemasan-label',
            eventName: 'icare:kemasan-label-search',
            query: item.nama,
          },
        });
      }

      for (const item of searchIndexData.perlengkapan) {
        items.push({
          id: `perlengkapan-${item.kode_perlengkapan}`,
          label: item.nama_perlengkapan,
          category: 'Perlengkapan',
          keywords: `${item.nama_perlengkapan} ${item.kode_perlengkapan} ${item.kategori} perlengkapan`.toLowerCase(),
          href: `/perlengkapan?search=${encodeURIComponent(item.nama_perlengkapan)}`,
          moduleSearch: {
            path: '/perlengkapan',
            eventName: 'icare:perlengkapan-search',
            query: item.nama_perlengkapan,
          },
        });
      }
    }

    for (const nav of visibleNavItems) {
      items.push({
        id: `menu-${nav.href}`,
        label: nav.label,
        category: 'Menu',
        keywords: `${nav.label} ${nav.mobileLabel} ${nav.href === '/' ? 'dashboard' : ''}`.toLowerCase(),
        href: nav.href,
      });
    }

    return items;
  }, [searchIndexData, visibleNavItems]);

  const { groupedResults, flatResults } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return {
        groupedResults: [] as Array<{
          category: SearchCategory;
          items: Array<GlobalSearchItem & { flatIndex: number }>;
        }>,
        flatResults: [] as GlobalSearchItem[],
      };
    }

    const byCategory = new Map<SearchCategory, GlobalSearchItem[]>();
    for (const cat of SEARCH_CATEGORY_ORDER) {
      byCategory.set(cat, []);
    }

    for (const item of globalSearchCatalog) {
      const bucket = byCategory.get(item.category);
      if (!bucket || bucket.length >= MAX_RESULTS_PER_CATEGORY) continue;
      if (item.keywords.includes(q)) {
        bucket.push(item);
      }
    }

    const grouped: Array<{
      category: SearchCategory;
      items: Array<GlobalSearchItem & { flatIndex: number }>;
    }> = [];
    const flat: GlobalSearchItem[] = [];

    for (const cat of SEARCH_CATEGORY_ORDER) {
      const bucket = byCategory.get(cat) ?? [];
      if (bucket.length === 0) continue;
      grouped.push({
        category: cat,
        items: bucket.map((item) => {
          const flatIndex = flat.length;
          flat.push(item);
          return { ...item, flatIndex };
        }),
      });
    }

    return { groupedResults: grouped, flatResults: flat };
  }, [globalSearchCatalog, searchQuery]);

  useEffect(() => {
    setSidebarOpen(false);
    setMobileSearchOpen(false);
    setSearchOpen(false);
    setActiveSearchIndex(-1);
    setSearchError(null);
  }, [pathname]);

  useEffect(() => {
    if (!searchOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        desktopSearchRef.current &&
        !desktopSearchRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
        setActiveSearchIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [searchOpen]);

  useEffect(() => {
    if (!mobileSearchOpen) return;
    mobileSearchInputRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSearchOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileSearchOpen]);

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

  function navigateToSearchItem(item: GlobalSearchItem) {
    setSearchError(null);
    setSearchOpen(false);
    setMobileSearchOpen(false);
    setActiveSearchIndex(-1);
    setSearchQuery('');

    if (item.moduleSearch && pathname === item.moduleSearch.path) {
      window.history.replaceState(null, '', item.href);
      window.dispatchEvent(
        new CustomEvent(item.moduleSearch.eventName, {
          detail: { search: item.moduleSearch.query },
        }),
      );
      return;
    }

    router.push(item.href);
  }

  function submitSearch(rawQuery: string, source: 'desktop' | 'mobile') {
    const q = rawQuery.trim();
    const focusInput = () => {
      if (source === 'mobile') mobileSearchInputRef.current?.focus();
      else desktopSearchInputRef.current?.focus();
    };

    if (!q) {
      setSearchError(
        'Masukkan nama barang, kode batch, atau nama menu dulu.',
      );
      setSearchOpen(false);
      focusInput();
      return;
    }

    // If user highlighted a suggestion via arrow keys, open it directly
    if (activeSearchIndex >= 0 && flatResults[activeSearchIndex]) {
      navigateToSearchItem(flatResults[activeSearchIndex]);
      return;
    }

    // Exact CKJ-... batch code navigates directly even if not yet cached
    const upper = q.toUpperCase();
    const exactBatch = flatResults.find((item) => item.exactCode === upper);
    if (exactBatch) {
      navigateToSearchItem(exactBatch);
      return;
    }
    if (
      upper.startsWith('CKJ-') ||
      /^[A-Z0-9]{2,}-\d{6}-\d{2,}(?:-[A-Z0-9]+)?$/.test(upper)
    ) {
      setSearchError(null);
      setSearchOpen(false);
      setMobileSearchOpen(false);
      setActiveSearchIndex(-1);
      setSearchQuery('');
      router.push(`/batches/${encodeURIComponent(upper)}`);
      return;
    }

    // Compute live matches against rawQuery in case Enter fired before state flush
    const lower = q.toLowerCase();
    const liveMatches =
      q === searchQuery.trim()
        ? flatResults
        : globalSearchCatalog.filter((item) => item.keywords.includes(lower));

    if (liveMatches.length === 1) {
      navigateToSearchItem(liveMatches[0]);
      return;
    }

    if (liveMatches.length > 1) {
      setSearchError(null);
      if (source === 'desktop') setSearchOpen(true);
      setActiveSearchIndex(0);
      focusInput();
      return;
    }

    setSearchError(
      `Tidak ditemukan hasil untuk "${q}". Coba nama barang, kode batch (CKJ-...), atau nama menu.`,
    );
    setSearchOpen(false);
    focusInput();
  }

  function handleSearchKeyDown(
    e: React.KeyboardEvent<HTMLInputElement>,
    source: 'desktop' | 'mobile',
  ) {
    if (e.key === 'ArrowDown') {
      if (flatResults.length === 0) return;
      e.preventDefault();
      if (source === 'desktop') setSearchOpen(true);
      setActiveSearchIndex((prev) =>
        prev < flatResults.length - 1 ? prev + 1 : 0,
      );
      return;
    }
    if (e.key === 'ArrowUp') {
      if (flatResults.length === 0) return;
      e.preventDefault();
      if (source === 'desktop') setSearchOpen(true);
      setActiveSearchIndex((prev) =>
        prev > 0 ? prev - 1 : flatResults.length - 1,
      );
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      submitSearch(e.currentTarget.value, source);
      return;
    }
    if (e.key === 'Escape') {
      setSearchOpen(false);
      setActiveSearchIndex(-1);
      if (searchError) setSearchError(null);
    }
  }

  function handleSearchSubmit(
    e: React.FormEvent<HTMLFormElement>,
    source: 'desktop' | 'mobile',
  ) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const raw = String(formData.get('q') ?? searchQuery);
    submitSearch(raw, source);
  }

  const renderSearchSuggestions = () => {
    if (groupedResults.length === 0) return null;
    return (
      <div
        role="listbox"
        aria-label="Saran pencarian"
        className="divide-y divide-zinc-100"
      >
        {groupedResults.map((group) => (
          <div key={group.category} className="py-1.5">
            <p className="px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              {group.category}
            </p>
            <ul>
              {group.items.map((item) => {
                const isActive = item.flatIndex === activeSearchIndex;
                return (
                  <li key={item.id} role="option" aria-selected={isActive}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveSearchIndex(item.flatIndex)}
                      onClick={() => navigateToSearchItem(item)}
                      className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2 text-left text-sm transition ${
                        isActive
                          ? 'bg-emerald-50 text-[#115E3B]'
                          : 'text-zinc-800 hover:bg-zinc-50'
                      }`}
                    >
                      <span className="min-w-0 truncate font-medium">
                        {item.label}
                      </span>
                      <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-600">
                        {item.category}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    );
  };

  function handleLogout() {
    logoutMutation.mutate(undefined, {
      onSuccess: () => {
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
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col justify-between border-r border-zinc-200/80 bg-white transition-transform duration-200 lg:w-[272px] lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col overflow-y-auto">
          {/* Brand MAIZSTOCK */}
          <div className="flex items-center justify-between gap-2 px-4 py-4">
            <Link href="/" className="flex min-w-0 items-center gap-3 py-1">
              <Image
                src="/images/logo-maizstock.svg"
                alt="Logo MAIZSTOCK"
                width={40}
                height={40}
                className="h-10 w-10 shrink-0 rounded-xl object-contain shadow-xs ring-1 ring-zinc-200/80"
              />
              <span className="flex min-w-0 flex-col justify-center">
                <span className="block truncate text-[16px] font-bold leading-none tracking-[0.06em] text-[#1D1D1F]">
                  MAIZSTOCK
                </span>
                <span className="mt-1.5 block truncate text-[12px] font-medium leading-none text-[#6E6E73]">
                  Inventory &amp; Production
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

        {/* Info akun & Keluar khusus mobile */}
        {user && (
          <div className="border-t border-zinc-100 p-4 lg:hidden">
            <div className="rounded-2xl border border-zinc-200/80 bg-[#F4F6F5] p-3">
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
          </div>
        )}
        {/* Identitas organisasi minimalis (desktop) */}
        <div className="hidden border-t border-zinc-100 px-5 py-3.5 lg:block">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            ICARE Pasuruan
          </p>
          <p className="mt-0.5 text-[12px] text-[#6E6E73]">
            Koperasi Jagung Jaya Abadi
          </p>
        </div>
      </aside>

      {/* Area Konten Utama */}
      <div className="flex min-h-screen flex-col lg:pl-[272px]">
        {/* Topbar */}
        <header className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Buka menu navigasi"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 sm:h-11 sm:w-11 lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>

              {/* Brand MAIZSTOCK di header untuk HP & layar kecil (sidebar tersembunyi) */}
              <Link
                href="/"
                className="flex min-w-0 items-center gap-2.5 sm:shrink-0 lg:hidden"
              >
                <Image
                  src="/images/logo-maizstock.svg"
                  alt="Logo MAIZSTOCK"
                  width={36}
                  height={36}
                  className="h-9 w-9 shrink-0 rounded-xl object-contain shadow-xs ring-1 ring-zinc-200/80"
                />
                <span className="flex min-w-0 flex-col justify-center">
                  <span className="block truncate text-[15px] font-bold leading-none tracking-[0.05em] text-[#1D1D1F] sm:text-[16px]">
                    MAIZSTOCK
                  </span>
                  <span className="mt-1 block truncate text-[11px] font-medium leading-none text-[#6E6E73] sm:text-[12px]">
                    <span className="sm:hidden">ICARE Pasuruan</span>
                    <span className="hidden sm:inline">
                      Inventory &amp; Production
                    </span>
                  </span>
                </span>
              </Link>

              <div
                ref={desktopSearchRef}
                className="relative hidden min-w-0 flex-1 max-w-sm sm:block"
              >
                <form onSubmit={(e) => handleSearchSubmit(e, 'desktop')}>
                  <button
                    type="submit"
                    aria-label="Cari barang, batch, atau menu"
                    className="absolute left-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-200/60 hover:text-zinc-700"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <input
                    ref={desktopSearchInputRef}
                    name="q"
                    type="search"
                    autoComplete="off"
                    value={searchQuery}
                    aria-invalid={Boolean(searchError)}
                    aria-expanded={searchOpen && groupedResults.length > 0}
                    onFocus={() => {
                      if (searchQuery.trim()) setSearchOpen(true);
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchQuery(val);
                      setActiveSearchIndex(-1);
                      setSearchOpen(Boolean(val.trim()));
                      if (searchError) setSearchError(null);
                    }}
                    onKeyDown={(e) => handleSearchKeyDown(e, 'desktop')}
                    placeholder="Cari barang, batch, atau menu..."
                    aria-label="Cari barang, batch, atau menu"
                    className={`h-11 w-full rounded-full border bg-[#F4F6F5] pl-10 pr-4 text-[16px] text-zinc-900 placeholder:text-zinc-500 focus:bg-white focus:outline-none ${
                      searchError
                        ? 'border-rose-300 focus:border-rose-500'
                        : 'border-zinc-200/80 focus:border-emerald-600'
                    }`}
                  />
                </form>

                {searchOpen && groupedResults.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-[60vh] overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-lg">
                    {renderSearchSuggestions()}
                  </div>
                )}

                {searchError && (
                  <div
                    role="alert"
                    className="absolute left-0 right-0 top-full z-50 mt-1.5 flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 shadow-sm"
                  >
                    <span>{searchError}</span>
                    <button
                      type="button"
                      onClick={() => setSearchError(null)}
                      aria-label="Tutup peringatan pencarian"
                      className="shrink-0 rounded p-0.5 text-rose-700 hover:bg-rose-100"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
              {modeBadge === 'demo' && (
                <span className="hidden rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[14px] font-medium text-amber-800 md:inline-flex">
                  Data contoh
                </span>
              )}

              {/* Tombol Cari khusus HP (< sm) */}
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setSearchError(null);
                  setMobileSearchOpen((prev) => !prev);
                }}
                aria-expanded={mobileSearchOpen}
                aria-label={mobileSearchOpen ? 'Tutup pencarian' : 'Buka pencarian'}
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition sm:hidden ${
                  mobileSearchOpen
                    ? 'border-[#155E3E] bg-emerald-50 text-[#155E3E]'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-emerald-50 hover:text-emerald-800'
                }`}
              >
                {mobileSearchOpen ? (
                  <X className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Search className="h-5 w-5" aria-hidden="true" />
                )}
              </button>

              {/* Tombol Notifikasi */}
              <div className="relative" ref={popoverRef}>
                <button
                  type="button"
                  onClick={() => {
                    const next = !notifOpen;
                    if (next) setMobileSearchOpen(false);
                    setNotifOpen(next);
                    if (next) void refetchNotifications();
                  }}
                  aria-expanded={notifOpen}
                  aria-label={
                    unreadCount > 0
                      ? `Notifikasi (${unreadCount} belum dibaca)`
                      : 'Notifikasi'
                  }
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 transition hover:bg-emerald-50 hover:text-emerald-800 sm:h-11 sm:w-11"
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
                          onClick={() => void refetchNotifications()}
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
                <div className="hidden items-center gap-2.5 rounded-full border border-zinc-200/80 bg-[#F4F6F5] py-1 pl-1.5 pr-3 md:flex">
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

              {/* Tombol Keluar */}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={logoutMutation.isPending}
                onClick={handleLogout}
                aria-label="Keluar dari akun"
                className="h-10 min-h-0 w-10 p-0 sm:h-auto sm:min-h-[44px] sm:w-auto sm:px-4"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Keluar</span>
              </Button>
            </div>
          </div>

          {/* Bar pencarian mobile yang terbuka saat tombol Cari diklik */}
          {mobileSearchOpen && (
            <div className="border-t border-zinc-200/70 bg-white px-3 py-2.5 sm:hidden">
              <form
                onSubmit={(e) => handleSearchSubmit(e, 'mobile')}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                    aria-hidden="true"
                  />
                  <input
                    ref={mobileSearchInputRef}
                    name="q"
                    type="search"
                    autoComplete="off"
                    value={searchQuery}
                    aria-invalid={Boolean(searchError)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setActiveSearchIndex(-1);
                      if (searchError) setSearchError(null);
                    }}
                    onKeyDown={(e) => handleSearchKeyDown(e, 'mobile')}
                    placeholder="Cari barang, batch, atau menu..."
                    aria-label="Cari barang, batch, atau menu"
                    className={`h-[42px] w-full rounded-full border bg-[#F4F6F5] pl-10 pr-4 text-[15px] text-zinc-900 placeholder:text-zinc-500 focus:bg-white focus:outline-none ${
                      searchError
                        ? 'border-rose-300 focus:border-rose-500'
                        : 'border-zinc-200/80 focus:border-emerald-600'
                    }`}
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] shrink-0 rounded-full bg-[#155E3E] px-4 text-[14px] font-semibold text-white transition hover:bg-[#114A31]"
                >
                  Cari
                </button>
              </form>
              {groupedResults.length > 0 && (
                <div className="mt-2 max-h-[55vh] overflow-y-auto rounded-2xl border border-zinc-200 bg-white">
                  {renderSearchSuggestions()}
                </div>
              )}
              {searchError && (
                <p
                  role="alert"
                  className="mt-2 px-1 text-xs font-medium text-rose-700"
                >
                  {searchError}
                </p>
              )}
            </div>
          )}
        </header>

        {logoutMutation.isError && (
          <p role="alert" className="bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 sm:px-6">
            Gagal keluar. Sesi masih aktif, silakan coba lagi.
          </p>
        )}

        {/* Konten halaman */}
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-7 md:pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-10">
          {children}
        </main>
      </div>

      {/* Bottom Navigation Mobile & Tablet (menyesuaikan hak akses peran) */}
      <nav
        aria-label="Navigasi bawah"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200/80 bg-white/95 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur-xs lg:hidden"
      >
        <div
          className="mx-auto grid max-w-xl gap-0.5 md:max-w-3xl md:gap-1"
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
                className={`group relative flex min-h-[50px] flex-col items-center justify-center gap-1 px-0.5 pt-1 pb-1.5 text-[10px] font-medium transition duration-150 active:scale-95 sm:text-[12px] md:min-h-[56px] ${
                  active
                    ? 'font-semibold text-[#155E3E]'
                    : 'text-zinc-500 hover:text-[#155E3E] active:text-[#155E3E]'
                }`}
              >
                <Icon
                  className="h-5 w-5 transition-transform duration-150 group-hover:-translate-y-0.5"
                  strokeWidth={active ? 2.3 : 1.8}
                  aria-hidden="true"
                />
                <span className="max-w-full truncate">{item.mobileLabel}</span>
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0 left-1/2 h-[3px] w-7 -translate-x-1/2 rounded-full transition-all duration-150 ${
                    active
                      ? 'scale-x-100 bg-[#155E3E] opacity-100'
                      : 'scale-x-0 bg-[#155E3E]/45 opacity-0 group-hover:scale-x-75 group-hover:opacity-100 group-active:scale-x-100 group-active:opacity-100'
                  }`}
                />
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
