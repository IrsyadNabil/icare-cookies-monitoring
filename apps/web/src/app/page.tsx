'use client';

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { gramDariNama } from '@cookies/shared';
import { ArrowUpRight, FileBarChart2, Users } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ShowMoreControl } from '@/components/ShowMoreControl';
import { StatusBadge } from '@/components/StatusBadge';
import { useSessionQuery } from '@/features/auth';
import {
  fetchDashboard,
  formatDateId,
  formatNumberId,
  type DashboardResponse,
  type MaterialSummaryRow,
} from '@/lib/api';

type StockSectionTab = 'bahan' | 'produk' | 'perlengkapan' | 'kemasan' | 'label';

type AlertLevel = 'kritis' | 'mendesak' | 'peringatan';

type TabAlertNote = {
  level: AlertLevel;
  text: string;
};

type TabAlert = {
  level: AlertLevel | null;
  count: number;
  notes: TabAlertNote[];
};

const VALID_STOCK_TABS: readonly StockSectionTab[] = [
  'bahan',
  'produk',
  'perlengkapan',
  'kemasan',
  'label',
];

const VALID_STATUS_FILTERS: readonly string[] = [
  'semua',
  'Expired',
  'Mendekati expired',
  'Aman',
  'Habis',
];

const STATUS_FILTER_LABEL: Record<string, string> = {
  Expired: 'Kedaluwarsa',
  'Mendekati expired': 'Hampir kedaluwarsa',
  Aman: 'Aman',
  Habis: 'Habis',
};

const LOW_STOCK_JENIS_TO_HREF: Record<string, string> = {
  'Bahan baku': '/bahan-baku',
  Kemasan: '/kemasan-label',
  Label: '/kemasan-label',
  Perlengkapan: '/perlengkapan',
};

interface ActionRow {
  id: string;
  priority: number;
  barang: string;
  sisa: string;
  statusLevel: AlertLevel;
  href: string;
}

const DASHBOARD_PAGE_SIZE = 5;

export default function DashboardPage() {
  const [modeBadge, setModeBadge] = useState<'demo' | 'database' | undefined>(
    undefined,
  );
  return (
    <AppShell modeBadge={modeBadge}>
      <DashboardContent onModeChange={setModeBadge} />
    </AppShell>
  );
}

function DashboardContent({
  onModeChange,
}: {
  onModeChange: (mode: 'demo' | 'database') => void;
}) {
  const { data: user } = useSessionQuery();
  const canViewReports =
    user?.peran === 'ADMIN' ||
    user?.peran === 'PENGURUS' ||
    user?.peran === 'PEMBINA';
  const isAdmin = user?.peran === 'ADMIN';

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState('semua');
  const [produkFilter, setProdukFilter] = useState('semua');
  const [kategoriPerlengkapan, setKategoriPerlengkapan] = useState('semua');
  const [periodeBahan, setPeriodeBahan] = useState<'semua' | '7d' | '30d' | 'bulan_ini'>('semua');
  const [jenisKemasan, setJenisKemasan] = useState('semua');
  const [jenisLabel, setJenisLabel] = useState('semua');
  const [jenisPerlengkapan, setJenisPerlengkapan] = useState('semua');
  const [activeTab, setActiveTab] = useState<StockSectionTab>('bahan');
  const [tabVisible, setTabVisible] = useState(DASHBOARD_PAGE_SIZE);
  const [actionVisible, setActionVisible] = useState(DASHBOARD_PAGE_SIZE);

  useEffect(() => {
    setTabVisible(DASHBOARD_PAGE_SIZE);
  }, [
    activeTab,
    statusFilter,
    produkFilter,
    kategoriPerlengkapan,
    periodeBahan,
    jenisKemasan,
    jenisLabel,
    jenisPerlengkapan,
  ]);

  const requestRef = useRef(0);

  const loadData = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboard({
        status: statusFilter,
        produk: produkFilter,
        kategoriPerlengkapan,
      });
      if (requestId !== requestRef.current) return;
      setData(res);
      onModeChange(res.meta.mode);
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Tidak dapat terhubung ke server API.',
      );
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [statusFilter, produkFilter, kategoriPerlengkapan, onModeChange]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const actionRows: ActionRow[] = useMemo(() => {
    if (!data) return [];
    const rows: ActionRow[] = [];

    const formatBatchLabel = (b: DashboardResponse['produkBatch'][number]) => {
      if (b.hasil_kemasan && b.hasil_kemasan.length > 1) {
        const sisaVarian = b.hasil_kemasan.filter((h) => h.sisa > 0);
        if (sisaVarian.length > 0) {
          return sisaVarian.map((h) => h.nama_produk).join(', ');
        }
      }
      return b.nama_produk;
    };

    for (const b of data.peringatan.batchExpired) {
      rows.push({
        id: `batch-exp-${b.kode_batch}`,
        priority: 0,
        barang: `${formatBatchLabel(b)} (${b.kode_batch})`,
        sisa: `${formatNumberId(b.sisa)} ${b.hasil_kemasan?.length ? 'kemasan' : 'pcs'}`,
        statusLevel: 'kritis',
        href: `/batches/${encodeURIComponent(b.kode_batch)}?from=beranda`,
      });
    }

    for (const bahan of data.peringatan.bahanMendekatiKedaluwarsa) {
      const isExpired = bahan.sisa_hari <= 0;
      rows.push({
        id: `bahan-exp-${bahan.id_masuk}`,
        priority: isExpired ? 0 : 1,
        barang: bahan.nama_bahan,
        sisa: `${formatNumberId(bahan.jumlah)} ${bahan.satuan}`,
        statusLevel: isExpired ? 'kritis' : 'mendesak',
        href: '/bahan-baku',
      });
    }

    for (const b of data.peringatan.batchMendekatiExpired) {
      rows.push({
        id: `batch-near-${b.kode_batch}`,
        priority: 1,
        barang: `${formatBatchLabel(b)} (${b.kode_batch})`,
        sisa: `${formatNumberId(b.sisa)} ${b.hasil_kemasan?.length ? 'kemasan' : 'pcs'}`,
        statusLevel: 'mendesak',
        href: `/batches/${encodeURIComponent(b.kode_batch)}?from=beranda`,
      });
    }

    for (const item of data.peringatan.stokMenipis) {
      const habis = item.status === 'Habis';
      rows.push({
        id: `stok-low-${item.jenis}-${item.kode}`,
        priority: habis ? 1 : 2,
        barang: item.nama,
        sisa: `${formatNumberId(item.sisa)} ${item.satuan}`,
        statusLevel: habis ? 'kritis' : 'peringatan',
        href: LOW_STOCK_JENIS_TO_HREF[item.jenis] ?? '/',
      });
    }

    return rows.sort((a, b) => a.priority - b.priority);
  }, [data]);

  const batchChartBars = useMemo(() => {
    const counts = {
      Aman: 0,
      Mendekati: 0,
      Expired: 0,
      Habis: 0,
    };
    if (data?.ringkasan.distribusiBatch) {
      counts.Aman = data.ringkasan.distribusiBatch.aman;
      counts.Mendekati = data.ringkasan.distribusiBatch.mendekatiExpired;
      counts.Expired = data.ringkasan.distribusiBatch.expired;
      counts.Habis = data.ringkasan.distribusiBatch.habis;
    } else if (data) {
      for (const b of data.produkBatch) {
        if (b.status === 'Aman') counts.Aman += 1;
        else if (b.status === 'Mendekati expired') counts.Mendekati += 1;
        else if (b.status === 'Expired') counts.Expired += 1;
        else counts.Habis += 1;
      }
    }
    const maxVal = Math.max(
      1,
      counts.Aman,
      counts.Mendekati,
      counts.Expired,
      counts.Habis,
    );
    return [
      {
        label: 'Aman',
        value: counts.Aman,
        heightPct: Math.max(24, Math.round((counts.Aman / maxVal) * 100)),
        style: 'bg-[#155E3E]',
      },
      {
        label: 'Hampir Kedaluwarsa',
        value: counts.Mendekati,
        heightPct: Math.max(24, Math.round((counts.Mendekati / maxVal) * 100)),
        style: 'bg-[#34A06B]',
      },
      {
        label: 'Kedaluwarsa',
        value: counts.Expired,
        heightPct: Math.max(24, Math.round((counts.Expired / maxVal) * 100)),
        style: 'bg-[#0F3D29]',
      },
      {
        label: 'Habis',
        value: counts.Habis,
        heightPct: Math.max(24, Math.round((counts.Habis / maxVal) * 100)),
        style:
          'bg-[repeating-linear-gradient(135deg,#d4d4d8_0px,#d4d4d8_3px,#f4f4f5_3px,#f4f4f5_8px)] border border-zinc-200',
      },
    ];
  }, [data]);

  // Track the most urgent expiry warning per material code so row badges match the tab alert (O(n))
  const bahanExpiryInfo = useMemo(() => {
    const map = new Map<
      string,
      {
        dateLabel: string;
        status: 'Expired' | 'Mendekati kedaluwarsa';
        sisaHari: number;
      }
    >();
    if (!data) return map;
    for (const w of data.peringatan.bahanMendekatiKedaluwarsa) {
      const existing = map.get(w.kode_bahan);
      if (!existing || w.sisa_hari < existing.sisaHari) {
        map.set(w.kode_bahan, {
          dateLabel: formatDateId(w.tanggal_kedaluwarsa),
          status: w.status,
          sisaHari: w.sisa_hari,
        });
      }
    }
    return map;
  }, [data]);

  // Compute per-tab alert badge & summary from unfiltered warning/summary data (O(n))
  const tabAlerts = useMemo<Record<StockSectionTab, TabAlert>>(() => {
    const empty: Record<StockSectionTab, TabAlert> = {
      bahan: { level: null, count: 0, notes: [] },
      produk: { level: null, count: 0, notes: [] },
      perlengkapan: { level: null, count: 0, notes: [] },
      kemasan: { level: null, count: 0, notes: [] },
      label: { level: null, count: 0, notes: [] },
    };
    if (!data) return empty;

    const bahanExpired = data.peringatan.bahanMendekatiKedaluwarsa.filter(
      (b) => b.sisa_hari <= 0,
    );
    const bahanNearExp = data.peringatan.bahanMendekatiKedaluwarsa.filter(
      (b) => b.sisa_hari > 0,
    );
    const lowStockByJenis = (jenis: string) =>
      data.peringatan.stokMenipis.filter((i) => i.jenis === jenis);

    const bahanLow = lowStockByJenis('Bahan baku');
    const bahanHabis = bahanLow.filter((item) => item.status === 'Habis');
    const bahanMenipis = bahanLow.length - bahanHabis.length;
    const bahanCodes = new Set([
      ...data.peringatan.bahanMendekatiKedaluwarsa.map((b) => b.kode_bahan),
      ...bahanLow.map((i) => i.kode),
    ]);
    const bahanNotes: TabAlertNote[] = [];
    if (bahanExpired.length > 0) {
      bahanNotes.push({
        level: 'kritis',
        text: `${bahanExpired.length} bahan kedaluwarsa — pisahkan`,
      });
    }
    if (bahanNearExp.length > 0) {
      bahanNotes.push({
        level: 'mendesak',
        text: `${bahanNearExp.length} bahan hampir kedaluwarsa — pakai lebih dulu`,
      });
    }
    if (bahanHabis.length > 0) {
      bahanNotes.push({
        level: 'kritis',
        text: `${bahanHabis.length} bahan habis — segera beli`,
      });
    }
    if (bahanMenipis > 0) {
      bahanNotes.push({
        level: 'peringatan',
        text: `${bahanMenipis} bahan stok menipis — beli lagi`,
      });
    }
    const bahanLevel: TabAlert['level'] =
      bahanExpired.length > 0 || bahanHabis.length > 0
        ? 'kritis'
        : bahanNearExp.length > 0
          ? 'mendesak'
          : bahanLow.length > 0
            ? 'peringatan'
            : null;

    const prodExpired = data.ringkasan.totalBatchExpired;
    const prodNear = data.ringkasan.totalBatchMendekatiExpired;
    const prodNotes: TabAlertNote[] = [];
    if (prodExpired > 0) {
      prodNotes.push({
        level: 'kritis',
        text: `${prodExpired} batch kedaluwarsa — jangan dijual`,
      });
    }
    if (prodNear > 0) {
      prodNotes.push({
        level: 'mendesak',
        text: `${prodNear} batch hampir kedaluwarsa — jual lebih dulu`,
      });
    }
    const prodLevel: TabAlert['level'] =
      prodExpired > 0 ? 'kritis' : prodNear > 0 ? 'mendesak' : null;

    const simpleLowAlert = (jenis: string, noun: string): TabAlert => {
      const items = lowStockByJenis(jenis);
      if (items.length === 0) {
        return { level: null, count: 0, notes: [] };
      }
      const habis = items.filter((item) => item.status === 'Habis').length;
      const menipis = items.length - habis;
      return {
        level: habis > 0 ? 'kritis' : 'peringatan',
        count: items.length,
        notes: [
          ...(habis > 0
            ? [
                {
                  level: 'kritis' as const,
                  text: `${habis} ${noun} habis — segera beli`,
                },
              ]
            : []),
          ...(menipis > 0
            ? [
                {
                  level: 'peringatan' as const,
                  text: `${menipis} ${noun} stok menipis — beli lagi`,
                },
              ]
            : []),
        ],
      };
    };

    return {
      bahan: {
        level: bahanLevel,
        count: bahanCodes.size,
        notes: bahanNotes,
      },
      produk: {
        level: prodLevel,
        count: prodExpired + prodNear,
        notes: prodNotes,
      },
      perlengkapan: simpleLowAlert('Perlengkapan', 'perlengkapan'),
      kemasan: simpleLowAlert('Kemasan', 'kemasan'),
      label: simpleLowAlert('Label', 'label'),
    };
  }, [data]);

  const firstLowStockTab = useCallback((): StockSectionTab => {
    if (!data) return 'bahan';
    const order: Array<{ jenis: string; tab: StockSectionTab }> = [
      { jenis: 'Bahan baku', tab: 'bahan' },
      { jenis: 'Kemasan', tab: 'kemasan' },
      { jenis: 'Label', tab: 'label' },
      { jenis: 'Perlengkapan', tab: 'perlengkapan' },
    ];
    for (const entry of order) {
      if (data.peringatan.stokMenipis.some((i) => i.jenis === entry.jenis)) {
        return entry.tab;
      }
    }
    return 'bahan';
  }, [data]);

  const openStockTab = useCallback(
    (tab: StockSectionTab, status = 'semua') => {
      setActiveTab(tab);
      setStatusFilter(status);
      setProdukFilter('semua');
      setKategoriPerlengkapan('semua');
      requestAnimationFrame(() => {
        document
          .getElementById('stok-utama')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    },
    [],
  );

  // Deep-link support when coming from a notification on another page (/?tab=...&status=...#stok-utama)
  const pendingScrollRef = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (
      tabParam &&
      VALID_STOCK_TABS.includes(tabParam as StockSectionTab)
    ) {
      const statusParam = params.get('status');
      setActiveTab(tabParam as StockSectionTab);
      setStatusFilter(
        statusParam && VALID_STATUS_FILTERS.includes(statusParam)
          ? statusParam
          : 'semua',
      );
      pendingScrollRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (data && pendingScrollRef.current) {
      pendingScrollRef.current = false;
      requestAnimationFrame(() => {
        document
          .getElementById('stok-utama')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [data]);

  useEffect(() => {
    const handleOpenEvent = (event: Event) => {
      const detail = (
        event as CustomEvent<{ tab?: string; status?: string }>
      ).detail;
      if (
        detail?.tab &&
        VALID_STOCK_TABS.includes(detail.tab as StockSectionTab)
      ) {
        const nextStatus =
          detail.status && VALID_STATUS_FILTERS.includes(detail.status)
            ? detail.status
            : 'semua';
        openStockTab(detail.tab as StockSectionTab, nextStatus);
      }
    };
    window.addEventListener('icare:open-stock-tab', handleOpenEvent);
    return () =>
      window.removeEventListener('icare:open-stock-tab', handleOpenEvent);
  }, [openStockTab]);

  const activeSimpleMaterials: MaterialSummaryRow[] = useMemo(() => {
    if (!data) return [];
    if (activeTab === 'kemasan') {
      return jenisKemasan === 'semua'
        ? data.kemasan
        : data.kemasan.filter((item) => item.kode === jenisKemasan);
    }
    if (activeTab === 'label') {
      return jenisLabel === 'semua'
        ? data.label
        : data.label.filter((item) => item.kode === jenisLabel);
    }
    if (periodeBahan === 'semua') return data.bahanBaku;
    const refDate = new Date(`${data.meta.referenceDate}T00:00:00`);
    return data.bahanBaku.filter((item) => {
      const hasExpiry = data.peringatan.bahanMendekatiKedaluwarsa.find(
        (b) => b.kode_bahan === item.kode,
      );
      if (!hasExpiry) return true;
      const expDate = new Date(`${hasExpiry.tanggal_kedaluwarsa}T00:00:00`);
      if (periodeBahan === '7d') {
        const limit = new Date(refDate);
        limit.setDate(limit.getDate() + 7);
        return expDate <= limit;
      }
      if (periodeBahan === '30d') {
        const limit = new Date(refDate);
        limit.setDate(limit.getDate() + 30);
        return expDate <= limit;
      }
      return (
        expDate.getFullYear() === refDate.getFullYear() &&
        expDate.getMonth() === refDate.getMonth()
      );
    });
  }, [data, activeTab, jenisKemasan, jenisLabel, periodeBahan]);

  const filteredPerlengkapan = useMemo(() => {
    if (!data) return [];
    return jenisPerlengkapan === 'semua'
      ? data.perlengkapan
      : data.perlengkapan.filter(
          (item) => item.kode_perlengkapan === jenisPerlengkapan,
        );
  }, [data, jenisPerlengkapan]);

  const produkBatchRows = useMemo(() => {
    if (!data) return [];
    return data.produkBatch.flatMap((b) => {
      if (b.hasil_kemasan && b.hasil_kemasan.length > 0) {
        const sorted = [...b.hasil_kemasan]
          .filter(
            (h) =>
              produkFilter === 'semua' ||
              h.kode_produk.toLowerCase() === produkFilter.toLowerCase(),
          )
          .sort((x, y) => {
            const gx = gramDariNama(x.nama_produk) ?? Number.POSITIVE_INFINITY;
            const gy = gramDariNama(y.nama_produk) ?? Number.POSITIVE_INFINITY;
            return gx !== gy ? gx - gy : x.id - y.id;
          });
        return sorted.map((h) => ({
          ...b,
          rowKey: `${b.kode_batch}::${h.id}`,
          kode_produk: h.kode_produk,
          nama_produk: h.nama_produk,
          jumlah_diproduksi: h.jumlah_kemasan,
          jumlah_keluar: h.jumlah_keluar,
          sisa: h.sisa,
          status:
            h.sisa <= 0
              ? ('Habis' as const)
              : b.sisa_hari <= 0
                ? ('Expired' as const)
                : b.sisa_hari <= 10
                  ? ('Mendekati expired' as const)
                  : ('Aman' as const),
        }));
      }
      return [{ ...b, rowKey: b.kode_batch }];
    });
  }, [data, produkFilter]);

  const groupedProdukBatches = useMemo(() => {
    const map = new Map<string, typeof produkBatchRows>();
    for (const row of produkBatchRows) {
      const list = map.get(row.kode_batch);
      if (list) list.push(row);
      else map.set(row.kode_batch, [row]);
    }
    return [...map.entries()].map(([kode_batch, rows]) => ({
      kode_batch,
      rows,
    }));
  }, [produkBatchRows]);

  return (
    <div className="space-y-6">
        {/* Header Dashboard */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              Beranda
            </h1>
            <p className="mt-1 text-sm text-zinc-500 sm:text-base">
              {data
                ? `Pantau stok & batch produksi · ${formatDateId(data.meta.referenceDate)}`
                : 'Sistem digital pengelolaan bahan baku & produksi Cookies Maizie'}
            </p>
          </div>
          {(canViewReports || isAdmin) && (
            <div className="flex flex-wrap items-center gap-2">
              {canViewReports && (
                <Link
                  href="/laporan"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#155E3E] px-5 text-sm font-semibold text-white transition hover:bg-[#104A31] sm:text-base"
                >
                  <FileBarChart2 className="h-4 w-4" aria-hidden="true" />
                  Dapatkan Laporan
                </Link>
              )}
              {isAdmin && (
                <Link
                  href="/akun"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-800 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-[#155E3E] lg:hidden"
                >
                  <Users className="h-4 w-4 text-[#155E3E]" aria-hidden="true" />
                  Kelola Akun
                </Link>
              )}
            </div>
          )}
        </section>

        {/* Loading State */}
        {loading && !data && (
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-10 text-center text-base text-zinc-500">
            Memuat data beranda...
          </div>
        )}

        {/* Error State */}
        {error && (
          <section
            role="alert"
            className="rounded-3xl border border-rose-200 bg-rose-50 p-6"
          >
            <h2 className="text-base font-semibold text-rose-800">
              Gagal memuat data beranda
            </h2>
            <p className="mt-1 text-sm text-rose-700">{error}</p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-full border border-rose-300 bg-white px-5 text-sm font-semibold text-rose-800 hover:bg-rose-100"
            >
              Coba lagi
            </button>
          </section>
        )}

        {data && (
          <>
            {/* 4 KPI Cards (Kartu pertama hijau gradasi seperti referensi) */}
            <section
              aria-label="Ringkasan utama"
              className="grid grid-cols-2 gap-4 xl:grid-cols-4"
            >
              <Link
                href="/produk?tab=jadi"
                className="group relative flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#0B3D26] via-[#0F5132] to-[#198754] p-5 text-white transition hover:opacity-95 sm:p-6"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-emerald-100">
                    Sisa Produk
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#0F5132]">
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-4 text-3xl font-bold tabular-nums sm:text-4xl">
                  {formatNumberId(data.ringkasan.totalSisaProduk)}
                </p>
                <p className="mt-2 text-xs text-emerald-100/90">
                  Total pcs tersedia di semua batch
                </p>
              </Link>

              <button
                type="button"
                onClick={() => openStockTab(firstLowStockTab())}
                className="flex w-full cursor-pointer flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-5 text-left transition hover:border-emerald-300 active:bg-zinc-50 sm:p-6"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-zinc-600">
                    Stok Menipis
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 text-zinc-700">
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-4 text-3xl font-bold tabular-nums text-zinc-900 sm:text-4xl">
                  {data.ringkasan.totalItemStokMenipis}
                </p>
                <p className="mt-2 text-xs text-yellow-800 font-medium">
                  Item perlu pengadaan
                </p>
              </button>

              <button
                type="button"
                onClick={() => openStockTab('produk', 'Mendekati expired')}
                className="flex w-full cursor-pointer flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-5 text-left transition hover:border-emerald-300 active:bg-zinc-50 sm:p-6"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-zinc-600">
                    Hampir Kedaluwarsa
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 text-zinc-700">
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-4 text-3xl font-bold tabular-nums text-zinc-900 sm:text-4xl">
                  {data.ringkasan.totalBatchMendekatiExpired}
                </p>
                <p className="mt-2 text-xs text-zinc-500">
                  Prioritaskan jual lebih dulu
                </p>
              </button>

              <button
                type="button"
                onClick={() => openStockTab('produk', 'Expired')}
                className="flex w-full cursor-pointer flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-5 text-left transition hover:border-rose-300 active:bg-zinc-50 sm:p-6"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-zinc-600">
                    Kedaluwarsa
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 text-zinc-700">
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p
                  className={`mt-4 text-3xl font-bold tabular-nums sm:text-4xl ${
                    data.ringkasan.totalBatchExpired > 0
                      ? 'text-rose-700'
                      : 'text-zinc-900'
                  }`}
                >
                  {data.ringkasan.totalBatchExpired}
                </p>
                <p className="mt-2 text-xs text-zinc-500">
                  Batch melewati masa simpan
                </p>
              </button>
            </section>

            {/* Baris Tengah: Ringkasan Status Batch (Chart Pill) + Perlu Tindakan */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Grafik Status Batch */}
              <div className="flex flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-6 lg:col-span-7">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-zinc-900">
                      Status Stok Produk Jadi
                    </h2>
                    <p className="text-sm text-zinc-500">
                      Kondisi masa simpan seluruh produk jadi
                    </p>
                  </div>
                  <Link
                    href="/produk?tab=jadi"
                    className="text-sm font-semibold text-[#155E3E] hover:underline"
                  >
                    Lihat semua
                  </Link>
                </div>

                <div className="mt-6 grid h-52 grid-cols-4 items-end gap-3 px-1 sm:gap-8 sm:px-6">
                  {batchChartBars.map((bar) => (
                    <div
                      key={bar.label}
                      className="flex h-full flex-col items-center justify-end gap-2"
                    >
                      <span className="text-sm font-bold tabular-nums text-zinc-900">
                        {bar.value}
                      </span>
                      <div className="flex h-32 w-full max-w-[64px] items-end">
                        <div
                          className={`w-full rounded-full transition-all ${bar.style}`}
                          style={{ height: `${bar.heightPct}%` }}
                          aria-label={`${bar.label}: ${bar.value} batch`}
                        />
                      </div>
                      <span className="flex h-8 items-start justify-center text-center text-xs font-medium leading-tight text-zinc-500">
                        {bar.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Kartu Perlu Tindakan */}
              <div className="flex flex-col rounded-3xl border border-zinc-200/80 bg-white p-6 lg:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-zinc-900">
                    Perlu Tindakan
                  </h2>
                  <span className="inline-flex min-w-[72px] items-center justify-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-[#155E3E]">
                    {actionRows.length} item
                  </span>
                </div>

                {actionRows.length === 0 ? (
                  <p className="mt-6 text-base text-zinc-500">
                    Semua stok dan batch dalam kondisi aman. Tidak ada
                    peringatan mendesak saat ini.
                  </p>
                ) : (
                  <>
                    <ul className="mt-4 divide-y divide-zinc-100">
                      {actionRows.slice(0, actionVisible).map((row) => (
                        <li
                          key={row.id}
                          className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                        >
                          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-900">
                            {row.barang}
                          </p>
                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={`inline-flex min-w-[68px] items-center justify-center rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${
                                row.statusLevel === 'kritis'
                                  ? 'bg-rose-50 text-rose-700'
                                  : row.statusLevel === 'mendesak'
                                    ? 'bg-orange-50 text-orange-800'
                                    : 'bg-yellow-50 text-yellow-800'
                              }`}
                            >
                              {row.sisa}
                            </span>
                            <Link
                              href={row.href}
                              className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50/60 px-3.5 text-xs font-semibold text-[#155E3E] transition hover:bg-[#155E3E] hover:text-white"
                            >
                              Buka
                            </Link>
                          </div>
                        </li>
                      ))}
                    </ul>
                    {actionRows.length > DASHBOARD_PAGE_SIZE && (
                      <div className="-mx-6 -mb-6 mt-4">
                        <ShowMoreControl
                          shownCount={Math.min(actionVisible, actionRows.length)}
                          totalCount={actionRows.length}
                          pageSize={DASHBOARD_PAGE_SIZE}
                          itemLabel="item"
                          onShowMore={() =>
                            setActionVisible((prev) => prev + DASHBOARD_PAGE_SIZE)
                          }
                          onShowLess={() => setActionVisible(DASHBOARD_PAGE_SIZE)}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            </section>

            {/* Tabel Utama Stok & Produk (Mudah dibaca & dipindai) */}
            <section
              id="stok-utama"
              aria-labelledby="heading-stok-utama"
              className="scroll-mt-24 overflow-hidden rounded-3xl border border-zinc-200/80 bg-white"
            >
              <div className="flex flex-col gap-4 border-b border-zinc-200/80 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div>
                  <h2
                    id="heading-stok-utama"
                    className="text-lg font-bold text-zinc-900"
                  >
                    Stok &amp; Produk
                  </h2>
                  <p className="mt-0.5 text-sm text-zinc-500">
                    Pilih kategori untuk melihat status.
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Pilih kategori stok"
                  className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
                >
                  {(
                    [
                      { key: 'bahan', label: 'Bahan' },
                      { key: 'produk', label: 'Produk' },
                      { key: 'kemasan', label: 'Kemasan' },
                      { key: 'label', label: 'Label' },
                      { key: 'perlengkapan', label: 'Perlengkapan' },
                    ] as const
                  ).map((tab) => {
                    const active = activeTab === tab.key;
                    const alert = tabAlerts[tab.key];
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-label={
                          alert.level
                            ? `${tab.label}, ${alert.count} perlu dicek`
                            : tab.label
                        }
                        onClick={() => setActiveTab(tab.key)}
                        className={`inline-flex min-h-[44px] cursor-pointer items-center justify-between rounded-2xl px-3.5 text-sm font-semibold whitespace-nowrap transition sm:shrink-0 sm:justify-center sm:rounded-full sm:px-4 ${
                          tab.key === 'perlengkapan'
                            ? 'col-span-2 sm:col-span-1'
                            : ''
                        } ${
                          active
                            ? 'bg-[#155E3E] text-white'
                            : 'border border-zinc-200 bg-white text-zinc-600 hover:border-emerald-200 hover:text-emerald-800'
                        }`}
                      >
                        {tab.label}
                        {alert.level && (
                          <span
                            aria-hidden="true"
                            className={`ml-2 inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[#C2410C] px-1.5 text-xs font-bold tabular-nums text-white ${
                              active ? 'ring-2 ring-white' : ''
                            }`}
                          >
                            {alert.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                key={activeTab}
                className="animate-tab-enter"
              >
                {tabAlerts[activeTab].notes.length > 0 && (
                  <div
                    role="status"
                    className={`flex flex-col gap-3 border-b px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 ${
                      tabAlerts[activeTab].level === 'kritis'
                        ? 'border-rose-100 bg-rose-50/70'
                        : tabAlerts[activeTab].level === 'mendesak'
                          ? 'border-orange-100 bg-orange-50/80'
                          : 'border-yellow-100 bg-yellow-50/80'
                    }`}
                  >
                    <ul className="space-y-1 text-sm">
                      {tabAlerts[activeTab].notes.map((note) => (
                        <li
                          key={note.text}
                          className={`flex items-center gap-2 font-medium ${
                            note.level === 'kritis'
                              ? 'text-rose-800'
                              : note.level === 'mendesak'
                                ? 'text-orange-800'
                                : 'text-yellow-900'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              note.level === 'kritis'
                                ? 'bg-rose-600'
                                : note.level === 'mendesak'
                                  ? 'bg-orange-500'
                                  : 'bg-yellow-500'
                            }`}
                          />
                          <span>{note.text}</span>
                        </li>
                      ))}
                    </ul>
                    {activeTab === 'bahan' &&
                      data.peringatan.bahanMendekatiKedaluwarsa.some(
                        (b) => b.sisa_hari <= 0,
                      ) && (
                        <Link
                          href="/bahan-baku"
                          className="inline-flex min-h-[38px] shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-rose-700 px-4 text-xs font-semibold text-white transition hover:bg-rose-800"
                        >
                          Pisahkan / Buang di Bahan Baku
                        </Link>
                      )}
                  </div>
                )}
              {/* Tab: Bahan / Kemasan / Label */}
              {(activeTab === 'bahan' ||
                activeTab === 'kemasan' ||
                activeTab === 'label') && (
                <>
                  <div className="grid grid-cols-1 gap-2 border-b border-zinc-100 px-5 py-4 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-2.5 sm:px-6">
                    {activeTab === 'bahan' && (
                      <select
                        aria-label="Filter periode bahan baku"
                        value={periodeBahan}
                        onChange={(e) =>
                          setPeriodeBahan(
                            e.target.value as 'semua' | '7d' | '30d' | 'bulan_ini',
                          )
                        }
                        className="h-11 w-full rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:w-auto sm:rounded-full"
                      >
                        <option value="semua">Semua periode</option>
                        <option value="7d">7 hari ke depan</option>
                        <option value="30d">30 hari ke depan</option>
                        <option value="bulan_ini">Bulan ini</option>
                      </select>
                    )}

                    {activeTab === 'kemasan' && (
                      <select
                        aria-label="Filter jenis kemasan"
                        value={jenisKemasan}
                        onChange={(e) => setJenisKemasan(e.target.value)}
                        className="h-11 w-full rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:w-auto sm:rounded-full"
                      >
                        <option value="semua">Semua jenis kemasan</option>
                        {data.kemasan.map((item) => (
                          <option key={item.kode} value={item.kode}>
                            {item.nama}
                          </option>
                        ))}
                      </select>
                    )}

                    {activeTab === 'label' && (
                      <select
                        aria-label="Filter jenis label"
                        value={jenisLabel}
                        onChange={(e) => setJenisLabel(e.target.value)}
                        className="h-11 w-full rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:w-auto sm:rounded-full"
                      >
                        <option value="semua">Semua jenis label</option>
                        {data.label.map((item) => (
                          <option key={item.kode} value={item.kode}>
                            {item.nama}
                          </option>
                        ))}
                      </select>
                    )}

                    <Link
                      href={
                        activeTab === 'bahan' ? '/bahan-baku' : '/kemasan-label'
                      }
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-emerald-200 bg-white px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50 sm:w-auto sm:rounded-full"
                    >
                      {activeTab === 'bahan'
                        ? 'Kelola bahan baku'
                        : activeTab === 'kemasan'
                          ? 'Kelola kemasan'
                          : 'Kelola label'}
                    </Link>
                  </div>

                  {activeSimpleMaterials.length === 0 ? (
                    <p className="p-8 text-center text-base text-zinc-500">
                      Belum ada data pada kategori ini.
                    </p>
                  ) : (
                    <>
                      {/* Mobile & Tablet */}
                      <ul className="divide-y divide-zinc-100 lg:hidden">
                        {activeSimpleMaterials.slice(0, tabVisible).map((row) => {
                          const expiryInfo =
                            activeTab === 'bahan'
                              ? bahanExpiryInfo.get(row.kode)
                              : undefined;
                          return (
                            <li key={row.kode} className="space-y-2 p-5">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-base font-semibold text-zinc-900">
                                  {row.nama}
                                </p>
                                <p className="shrink-0 text-base font-bold tabular-nums text-zinc-900">
                                  {formatNumberId(row.sisa)} {row.satuan}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                <span className="text-zinc-500 tabular-nums">
                                  Min {formatNumberId(row.stok_minimum)}{' '}
                                  {row.satuan}
                                  {expiryInfo &&
                                    ` · Kedaluwarsa ${expiryInfo.dateLabel}`}
                                </span>
                                {expiryInfo && row.status !== 'Aman' ? (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <StatusBadge status={expiryInfo.status} />
                                    <StatusBadge status={row.status} />
                                  </div>
                                ) : (
                                  <StatusBadge
                                    status={
                                      expiryInfo ? expiryInfo.status : row.status
                                    }
                                  />
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>

                      {/* Desktop */}
                      <div className="hidden overflow-x-auto lg:block">
                        <table className="w-full text-left text-sm xl:text-base">
                          <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                            <tr>
                              <th className="px-4 py-3.5 font-semibold xl:px-6 xl:py-4">
                                Nama Barang
                              </th>
                              <th className="px-3 py-3.5 text-right font-semibold xl:px-4 xl:py-4">
                                Sisa
                              </th>
                              <th className="px-3 py-3.5 text-right font-semibold xl:px-4 xl:py-4">
                                Minimum
                              </th>
                              <th className="px-3 py-3.5 font-semibold xl:px-4 xl:py-4">
                                Satuan
                              </th>
                              {activeTab === 'bahan' ? (
                                <th className="px-3 py-3.5 font-semibold xl:px-4 xl:py-4">
                                  Kedaluwarsa Terdekat
                                </th>
                              ) : (
                                <th className="px-3 py-3.5 text-right font-semibold xl:px-4 xl:py-4">
                                  Rusak
                                </th>
                              )}
                              <th className="px-4 py-3.5 font-semibold xl:px-6 xl:py-4">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100">
                            {activeSimpleMaterials.slice(0, tabVisible).map((row) => {
                              const expiryInfo =
                                activeTab === 'bahan'
                                  ? bahanExpiryInfo.get(row.kode)
                                  : undefined;
                              return (
                                <tr
                                  key={row.kode}
                                  className="transition hover:bg-emerald-50/35"
                                >
                                  <td className="px-4 py-3.5 font-medium text-zinc-900 xl:px-6 xl:py-4">
                                    {row.nama}
                                  </td>
                                  <td className="px-3 py-3.5 text-right font-bold tabular-nums text-zinc-900 xl:px-4 xl:py-4">
                                    {formatNumberId(row.sisa)}
                                  </td>
                                  <td className="px-3 py-3.5 text-right tabular-nums text-zinc-500 xl:px-4 xl:py-4">
                                    {formatNumberId(row.stok_minimum)}
                                  </td>
                                  <td className="px-3 py-3.5 text-sm text-zinc-500 xl:px-4 xl:py-4">
                                    {row.satuan}
                                  </td>
                                  {activeTab === 'bahan' ? (
                                    <td className="px-3 py-3.5 text-sm tabular-nums text-zinc-600 xl:px-4 xl:py-4">
                                      {expiryInfo?.dateLabel ?? '—'}
                                    </td>
                                  ) : (
                                    <td className="px-3 py-3.5 text-right tabular-nums text-zinc-600 xl:px-4 xl:py-4">
                                      {formatNumberId(row.total_rusak)}
                                    </td>
                                  )}
                                  <td className="px-4 py-3.5 xl:px-6 xl:py-4">
                                    {expiryInfo &&
                                    row.status !== 'Aman' ? (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <StatusBadge
                                          status={expiryInfo.status}
                                        />
                                        <StatusBadge status={row.status} />
                                      </div>
                                    ) : (
                                      <StatusBadge
                                        status={
                                          expiryInfo
                                            ? expiryInfo.status
                                            : row.status
                                        }
                                      />
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <ShowMoreControl
                        shownCount={Math.min(
                          tabVisible,
                          activeSimpleMaterials.length,
                        )}
                        totalCount={activeSimpleMaterials.length}
                        pageSize={DASHBOARD_PAGE_SIZE}
                        itemLabel="item"
                        onShowMore={() =>
                          setTabVisible((prev) => prev + DASHBOARD_PAGE_SIZE)
                        }
                        onShowLess={() => setTabVisible(DASHBOARD_PAGE_SIZE)}
                      />
                    </>
                  )}
                </>
              )}

              {/* Tab: Produk per Batch */}
              {activeTab === 'produk' && (
                <div>
                  <div className="grid grid-cols-1 gap-2 border-b border-zinc-100 px-5 py-4 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-2.5 sm:px-6">
                    <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
                      <select
                        aria-label="Filter status batch"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="h-11 w-full rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:w-auto sm:rounded-full"
                      >
                        <option value="semua">Semua status</option>
                        <option value="Expired">Kedaluwarsa</option>
                        <option value="Mendekati expired">
                          Hampir kedaluwarsa
                        </option>
                        <option value="Aman">Aman</option>
                        <option value="Habis">Habis</option>
                      </select>

                      <select
                        aria-label="Filter varian produk"
                        value={produkFilter}
                        onChange={(e) => setProdukFilter(e.target.value)}
                        className="h-11 w-full rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:w-auto sm:rounded-full"
                      >
                        <option value="semua">Semua produk</option>
                        {data.daftarProduk.map((p) => (
                          <option key={p.kode_produk} value={p.kode_produk}>
                            {p.nama_produk}
                          </option>
                        ))}
                      </select>
                    </div>

                    <Link
                      href="/produk?tab=jadi"
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-emerald-200 bg-white px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50 sm:w-auto sm:rounded-full"
                    >
                      Kelola produk
                    </Link>
                  </div>

                  {statusFilter !== 'semua' && (
                    <div className="flex items-center justify-between gap-3 border-b border-zinc-100 bg-zinc-50/70 px-5 py-3 sm:px-6">
                      <div className="min-w-0">
                        <p className="text-xs text-zinc-500">Menampilkan</p>
                        <p className="truncate text-sm font-semibold text-zinc-900">
                          {STATUS_FILTER_LABEL[statusFilter] ?? statusFilter}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStatusFilter('semua')}
                        className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-2xl border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-800 whitespace-nowrap transition hover:bg-zinc-100 active:bg-zinc-200 sm:rounded-full"
                      >
                        Tampilkan semua
                      </button>
                    </div>
                  )}

                  {data.produkBatch.length === 0 ? (
                    <p className="p-8 text-center text-base text-zinc-500">
                      Tidak ada batch yang sesuai dengan filter.
                    </p>
                  ) : (
                    <>
                      {/* Mobile & Tablet */}
                      <div className="space-y-3 p-4 lg:hidden">
                        {groupedProdukBatches
                          .slice(0, tabVisible)
                          .map(({ kode_batch, rows }) => (
                            <article
                              key={kode_batch}
                              className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white"
                            >
                              <div className="border-b border-zinc-200/80 bg-[#F7FAF8]/70 px-4 py-2.5">
                                <Link
                                  href={`/batches/${encodeURIComponent(kode_batch)}?from=beranda`}
                                  className="font-mono text-base font-bold text-[#155E3E] hover:underline"
                                >
                                  {kode_batch}
                                </Link>
                              </div>
                              <div className="divide-y divide-zinc-100">
                                {rows.map((b) => (
                                  <div key={b.rowKey} className="space-y-1.5 p-4">
                                    <div className="flex items-start justify-between gap-2">
                                      <p className="text-sm font-semibold text-zinc-900">
                                        {b.nama_produk}
                                      </p>
                                      <StatusBadge status={b.status} />
                                    </div>
                                    <p className="text-sm text-zinc-500 tabular-nums">
                                      Sisa{' '}
                                      <strong className="text-zinc-900">
                                        {b.sisa} pcs
                                      </strong>{' '}
                                      (Kedaluwarsa {formatDateId(b.tanggal_expired)})
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </article>
                          ))}
                      </div>

                      {/* Desktop */}
                      <div className="hidden overflow-x-auto lg:block">
                        <table className="w-full text-left text-sm xl:text-base">
                          <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                            <tr>
                              <th className="px-4 py-3.5 font-semibold whitespace-nowrap xl:px-6 xl:py-4">
                                Kode Batch
                              </th>
                              <th className="px-3 py-3.5 font-semibold xl:px-4 xl:py-4">
                                Produk
                              </th>
                              <th className="px-3 py-3.5 text-right font-semibold whitespace-nowrap xl:px-4 xl:py-4">
                                Produksi
                              </th>
                              <th className="px-3 py-3.5 text-right font-semibold whitespace-nowrap xl:px-4 xl:py-4">
                                Keluar
                              </th>
                              <th className="px-3 py-3.5 text-right font-semibold whitespace-nowrap xl:px-4 xl:py-4">
                                Sisa (pcs)
                              </th>
                              <th className="px-3 py-3.5 font-semibold whitespace-nowrap xl:px-4 xl:py-4">
                                Kedaluwarsa
                              </th>
                              <th className="px-4 py-3.5 font-semibold whitespace-nowrap xl:px-6 xl:py-4">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {groupedProdukBatches
                              .slice(0, tabVisible)
                              .map(({ kode_batch, rows }, groupIdx) => (
                                <Fragment key={kode_batch}>
                                  {rows.map((b, idx) => {
                                    const isFirstRow = idx === 0;
                                    const borderTopClass =
                                      groupIdx === 0 && isFirstRow
                                        ? ''
                                        : isFirstRow
                                          ? 'border-t border-zinc-200/80'
                                          : 'border-t border-zinc-100';
                                    return (
                                      <tr
                                        key={b.rowKey}
                                        className={`transition hover:bg-emerald-50/35 ${borderTopClass}`}
                                      >
                                        {isFirstRow && (
                                          <td
                                            rowSpan={rows.length}
                                            className="bg-white px-4 py-3.5 align-middle font-mono font-semibold whitespace-nowrap xl:px-6 xl:py-4"
                                          >
                                            <Link
                                              href={`/batches/${encodeURIComponent(kode_batch)}?from=beranda`}
                                              className="text-[#155E3E] hover:underline"
                                            >
                                              {kode_batch}
                                            </Link>
                                          </td>
                                        )}
                                        <td className="px-3 py-3.5 text-zinc-700 xl:px-4 xl:py-4">
                                          {b.nama_produk}
                                        </td>
                                        <td className="px-3 py-3.5 text-right tabular-nums text-zinc-500 whitespace-nowrap xl:px-4 xl:py-4">
                                          {b.jumlah_diproduksi}
                                        </td>
                                        <td className="px-3 py-3.5 text-right tabular-nums text-zinc-500 whitespace-nowrap xl:px-4 xl:py-4">
                                          {b.jumlah_keluar}
                                        </td>
                                        <td className="px-3 py-3.5 text-right font-bold tabular-nums text-zinc-900 whitespace-nowrap xl:px-4 xl:py-4">
                                          {b.sisa}
                                        </td>
                                        <td className="px-3 py-3.5 text-sm tabular-nums text-zinc-600 whitespace-nowrap xl:px-4 xl:py-4">
                                          {formatDateId(b.tanggal_expired)}
                                        </td>
                                        <td className="px-4 py-3.5 whitespace-nowrap xl:px-6 xl:py-4">
                                          <StatusBadge status={b.status} />
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </Fragment>
                              ))}
                          </tbody>
                        </table>
                      </div>
                      <ShowMoreControl
                        shownCount={Math.min(
                          tabVisible,
                          groupedProdukBatches.length,
                        )}
                        totalCount={groupedProdukBatches.length}
                        pageSize={DASHBOARD_PAGE_SIZE}
                        itemLabel="batch"
                        onShowMore={() =>
                          setTabVisible((prev) => prev + DASHBOARD_PAGE_SIZE)
                        }
                        onShowLess={() => setTabVisible(DASHBOARD_PAGE_SIZE)}
                      />
                    </>
                  )}
                </div>
              )}

              {/* Tab: Perlengkapan */}
              {activeTab === 'perlengkapan' && (
                <div>
                  <div className="grid grid-cols-1 gap-2 border-b border-zinc-100 px-5 py-4 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-2.5 sm:px-6">
                    <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
                      <select
                        aria-label="Filter kategori perlengkapan"
                        value={kategoriPerlengkapan}
                        onChange={(e) => setKategoriPerlengkapan(e.target.value)}
                        className="h-11 w-full rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:w-auto sm:rounded-full"
                      >
                        <option value="semua">Semua kategori</option>
                        <option value="APD/higiene">APD / Higiene</option>
                        <option value="pendukung produksi">
                          Pendukung produksi
                        </option>
                      </select>

                      <select
                        aria-label="Filter jenis perlengkapan"
                        value={jenisPerlengkapan}
                        onChange={(e) => setJenisPerlengkapan(e.target.value)}
                        className="h-11 w-full rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:w-auto sm:rounded-full"
                      >
                        <option value="semua">Semua jenis perlengkapan</option>
                        {data.perlengkapan.map((item) => (
                          <option
                            key={item.kode_perlengkapan}
                            value={item.kode_perlengkapan}
                          >
                            {item.nama_perlengkapan}
                          </option>
                        ))}
                      </select>
                    </div>

                    <Link
                      href="/perlengkapan"
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-emerald-200 bg-white px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50 sm:w-auto sm:rounded-full"
                    >
                      Kelola perlengkapan
                    </Link>
                  </div>

                  {filteredPerlengkapan.length === 0 ? (
                    <p className="p-8 text-center text-base text-zinc-500">
                      Belum ada data perlengkapan untuk kategori ini.
                    </p>
                  ) : (
                    <>
                      {/* Mobile & Tablet */}
                      <ul className="divide-y divide-zinc-100 lg:hidden">
                        {filteredPerlengkapan.slice(0, tabVisible).map((item) => (
                          <li
                            key={item.kode_perlengkapan}
                            className="space-y-2 p-5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-base font-semibold text-zinc-900">
                                {item.nama_perlengkapan}
                              </p>
                              <p className="shrink-0 text-base font-bold tabular-nums text-zinc-900">
                                {formatNumberId(item.sisa)} {item.satuan}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                              <span className="text-zinc-500 tabular-nums">
                                Min {formatNumberId(item.stok_minimum)}{' '}
                                {item.satuan} · {item.kategori}
                              </span>
                              <StatusBadge status={item.status} />
                            </div>
                          </li>
                        ))}
                      </ul>

                      {/* Desktop */}
                      <div className="hidden overflow-x-auto lg:block">
                        <table className="w-full text-left text-sm xl:text-base">
                          <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                            <tr>
                              <th className="px-4 py-3.5 font-semibold xl:px-6 xl:py-4">
                                Perlengkapan
                              </th>
                              <th className="px-3 py-3.5 font-semibold xl:px-4 xl:py-4">
                                Kategori
                              </th>
                              <th className="px-3 py-3.5 text-right font-semibold xl:px-4 xl:py-4">
                                Sisa
                              </th>
                              <th className="px-3 py-3.5 text-right font-semibold xl:px-4 xl:py-4">
                                Minimum
                              </th>
                              <th className="px-3 py-3.5 font-semibold xl:px-4 xl:py-4">
                                Satuan
                              </th>
                              <th className="px-4 py-3.5 font-semibold xl:px-6 xl:py-4">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100">
                            {filteredPerlengkapan.slice(0, tabVisible).map((item) => (
                              <tr
                                key={item.kode_perlengkapan}
                                className="transition hover:bg-emerald-50/35"
                              >
                                <td className="px-4 py-3.5 font-medium text-zinc-900 xl:px-6 xl:py-4">
                                  {item.nama_perlengkapan}
                                </td>
                                <td className="px-3 py-3.5 text-sm text-zinc-600 xl:px-4 xl:py-4">
                                  {item.kategori.toLowerCase() === 'apd/higiene'
                                    ? 'APD / Higiene'
                                    : item.kategori.toLowerCase() ===
                                        'pendukung produksi'
                                      ? 'Pendukung produksi'
                                      : item.kategori}
                                </td>
                                <td className="px-3 py-3.5 text-right font-bold tabular-nums text-zinc-900 xl:px-4 xl:py-4">
                                  {formatNumberId(item.sisa)}
                                </td>
                                <td className="px-3 py-3.5 text-right tabular-nums text-zinc-500 xl:px-4 xl:py-4">
                                  {formatNumberId(item.stok_minimum)}
                                </td>
                                <td className="px-3 py-3.5 text-sm text-zinc-500 xl:px-4 xl:py-4">
                                  {item.satuan}
                                </td>
                                <td className="px-4 py-3.5 xl:px-6 xl:py-4">
                                  <StatusBadge status={item.status} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <ShowMoreControl
                        shownCount={Math.min(
                          tabVisible,
                          filteredPerlengkapan.length,
                        )}
                        totalCount={filteredPerlengkapan.length}
                        pageSize={DASHBOARD_PAGE_SIZE}
                        itemLabel="perlengkapan"
                        onShowMore={() =>
                          setTabVisible((prev) => prev + DASHBOARD_PAGE_SIZE)
                        }
                        onShowLess={() => setTabVisible(DASHBOARD_PAGE_SIZE)}
                      />
                    </>
                  )}
                </div>
              )}
              </div>
            </section>
          </>
        )}
    </div>
  );
}
