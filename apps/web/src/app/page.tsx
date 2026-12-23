'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Plus } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import {
  fetchDashboard,
  formatDateId,
  formatNumberId,
  type DashboardResponse,
  type MaterialSummaryRow,
} from '@/lib/api';

type StockSectionTab = 'bahan' | 'produk' | 'perlengkapan' | 'kemasan' | 'label';

interface ActionRow {
  id: string;
  priority: number;
  barang: string;
  subLabel: string;
  sisa: string;
  batasAtauTanggal: string;
  tindakan: string;
  statusLevel: 'kritis' | 'peringatan';
  href: string;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState('semua');
  const [produkFilter, setProdukFilter] = useState('semua');
  const [kategoriPerlengkapan, setKategoriPerlengkapan] = useState('semua');
  const [activeTab, setActiveTab] = useState<StockSectionTab>('bahan');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboard({
        status: statusFilter,
        produk: produkFilter,
        kategoriPerlengkapan,
      });
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Tidak dapat terhubung ke server API (port 3001).',
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, produkFilter, kategoriPerlengkapan]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const actionRows: ActionRow[] = useMemo(() => {
    if (!data) return [];
    const rows: ActionRow[] = [];

    for (const b of data.peringatan.batchExpired) {
      rows.push({
        id: `batch-exp-${b.kode_batch}`,
        priority: 0,
        barang: `${b.nama_produk} (${b.kode_batch})`,
        subLabel: 'Kedaluwarsa',
        sisa: `${formatNumberId(b.sisa)} pcs`,
        batasAtauTanggal: formatDateId(b.tanggal_expired),
        tindakan: 'Pisahkan, jangan dijual',
        statusLevel: 'kritis',
        href: `/batches/${encodeURIComponent(b.kode_batch)}`,
      });
    }

    for (const bahan of data.peringatan.bahanMendekatiKedaluwarsa) {
      const isExpired = bahan.sisa_hari < 0;
      rows.push({
        id: `bahan-exp-${bahan.id_masuk}`,
        priority: isExpired ? 0 : 1,
        barang: bahan.nama_bahan,
        subLabel: isExpired ? 'Kedaluwarsa' : 'Mendekati kedaluwarsa',
        sisa: `${formatNumberId(bahan.jumlah)} ${bahan.satuan}`,
        batasAtauTanggal: formatDateId(bahan.tanggal_kedaluwarsa),
        tindakan: isExpired ? 'Pisahkan bahan' : 'Pakai lebih dulu',
        statusLevel: isExpired ? 'kritis' : 'peringatan',
        href: '#stok-utama',
      });
    }

    for (const b of data.peringatan.batchMendekatiExpired) {
      rows.push({
        id: `batch-near-${b.kode_batch}`,
        priority: 1,
        barang: `${b.nama_produk} (${b.kode_batch})`,
        subLabel: 'Mendekati kedaluwarsa',
        sisa: `${formatNumberId(b.sisa)} pcs`,
        batasAtauTanggal: formatDateId(b.tanggal_expired),
        tindakan: 'Jual lebih dulu',
        statusLevel: 'peringatan',
        href: `/batches/${encodeURIComponent(b.kode_batch)}`,
      });
    }

    for (const item of data.peringatan.stokMenipis) {
      rows.push({
        id: `stok-low-${item.kode}`,
        priority: 2,
        barang: item.nama,
        subLabel: 'Stok menipis',
        sisa: `${formatNumberId(item.sisa)} ${item.satuan}`,
        batasAtauTanggal: `Min ${formatNumberId(item.stok_minimum)} ${item.satuan}`,
        tindakan: 'Beli lagi',
        statusLevel: 'peringatan',
        href: item.jenis === 'Perlengkapan' ? '/perlengkapan' : '#stok-utama',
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
    if (data) {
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
        label: 'Hampir Exp',
        value: counts.Mendekati,
        heightPct: Math.max(24, Math.round((counts.Mendekati / maxVal) * 100)),
        style: 'bg-[#34A06B]',
      },
      {
        label: 'Expired',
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

  const bahanNearestExpiry = useMemo(() => {
    const map = new Map<string, string>();
    if (!data) return map;
    for (const w of data.peringatan.bahanMendekatiKedaluwarsa) {
      if (!map.has(w.kode_bahan)) {
        map.set(w.kode_bahan, formatDateId(w.tanggal_kedaluwarsa));
      }
    }
    return map;
  }, [data]);

  const activeSimpleMaterials: MaterialSummaryRow[] = data
    ? activeTab === 'kemasan'
      ? data.kemasan
      : activeTab === 'label'
        ? data.label
        : data.bahanBaku
    : [];

  return (
    <AppShell modeBadge={data?.meta.mode}>
      <div className="space-y-6">
        {/* Header Dashboard */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              Dashboard
            </h1>
            <p className="mt-1 text-sm text-zinc-500 sm:text-base">
              {data
                ? `Pantau stok & batch produksi · ${formatDateId(data.meta.referenceDate)}`
                : 'Monitoring produksi Cookies Jagung KWT Dahlia Indah'}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <Link
              href="/batches/baru"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#155E3E] px-5 text-sm font-semibold text-white transition hover:bg-[#104A31] sm:text-base"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Catat Produksi
            </Link>
            <Link
              href="/perlengkapan?aksi=masuk"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-zinc-300 bg-white px-5 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50 sm:text-base"
            >
              Barang Masuk
            </Link>
          </div>
        </section>

        {/* Loading State */}
        {loading && !data && (
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-10 text-center text-base text-zinc-500">
            Memuat data dashboard...
          </div>
        )}

        {/* Error State */}
        {error && (
          <section
            role="alert"
            className="rounded-3xl border border-rose-200 bg-rose-50 p-6"
          >
            <h2 className="text-base font-semibold text-rose-800">
              Gagal memuat data dashboard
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
                href="/batches"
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

              <Link
                href="#stok-utama"
                className="flex flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-5 transition hover:border-emerald-300 sm:p-6"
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
                <p className="mt-2 text-xs text-amber-700 font-medium">
                  Item di bawah stok minimum
                </p>
              </Link>

              <Link
                href="/batches"
                className="flex flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-5 transition hover:border-emerald-300 sm:p-6"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-zinc-600">
                    Mendekati Exp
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
              </Link>

              <Link
                href="/batches"
                className="flex flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-5 transition hover:border-rose-300 sm:p-6"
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
              </Link>
            </section>

            {/* Baris Tengah: Ringkasan Status Batch (Chart Pill) + Perlu Tindakan */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Grafik Status Batch */}
              <div className="flex flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-6 lg:col-span-7">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-zinc-900">
                      Ringkasan Batch Produksi
                    </h2>
                    <p className="text-sm text-zinc-500">
                      Distribusi status seluruh batch aktif
                    </p>
                  </div>
                  <Link
                    href="/batches"
                    className="text-sm font-semibold text-[#155E3E] hover:underline"
                  >
                    Lihat semua
                  </Link>
                </div>

                <div className="mt-6 grid h-48 grid-cols-4 items-end gap-4 px-2 sm:gap-8 sm:px-6">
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
                      <span className="text-xs font-medium text-zinc-500 whitespace-nowrap">
                        {bar.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Kartu Perlu Tindakan (terinspirasi Reminders di referensi) */}
              <div className="flex flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-6 lg:col-span-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-zinc-900">
                      Perlu Tindakan
                    </h2>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#155E3E]">
                      {actionRows.length} item
                    </span>
                  </div>

                  {actionRows.length === 0 ? (
                    <p className="mt-6 text-base text-zinc-500">
                      Semua stok dan batch dalam kondisi aman. Tidak ada
                      peringatan mendesak saat ini.
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-zinc-100">
                      {actionRows.slice(0, 4).map((row) => (
                        <li
                          key={row.id}
                          className="flex items-start justify-between gap-3 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-zinc-900">
                              {row.barang}
                            </p>
                            <p className="mt-0.5 text-xs text-zinc-500">
                              {row.tindakan} · {row.batasAtauTanggal}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              row.statusLevel === 'kritis'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {row.sisa}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <Link
                  href="/batches"
                  className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#155E3E] px-5 text-sm font-semibold text-white transition hover:bg-[#104A31]"
                >
                  Buka Daftar Batch (FEFO)
                </Link>
              </div>
            </section>

            {/* Tabel Utama Stok & Produk (Mudah dibaca & dipindai) */}
            <section
              id="stok-utama"
              aria-labelledby="heading-stok-utama"
              className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white"
            >
              <div className="flex flex-col gap-4 border-b border-zinc-200/80 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div>
                  <h2
                    id="heading-stok-utama"
                    className="text-lg font-bold text-zinc-900"
                  >
                    {activeTab === 'bahan' && 'Stok Bahan Baku'}
                    {activeTab === 'produk' && 'Produk per Batch (FEFO)'}
                    {activeTab === 'perlengkapan' && 'Perlengkapan Habis Pakai'}
                    {activeTab === 'kemasan' && 'Kemasan Kosong'}
                    {activeTab === 'label' && 'Label'}
                  </h2>
                  <p className="text-sm text-zinc-500">
                    Pilih kategori untuk melihat sisa stok dan status.
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Pilih kategori stok"
                  className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
                >
                  {(
                    [
                      { key: 'bahan', label: 'Bahan' },
                      { key: 'produk', label: 'Produk' },
                      { key: 'perlengkapan', label: 'Perlengkapan' },
                      { key: 'kemasan', label: 'Kemasan' },
                      { key: 'label', label: 'Label' },
                    ] as const
                  ).map((tab) => {
                    const active = activeTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(tab.key)}
                        className={`inline-flex min-h-[42px] shrink-0 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap transition ${
                          active
                            ? 'bg-[#155E3E] text-white'
                            : 'border border-zinc-200 bg-white text-zinc-600 hover:border-emerald-200 hover:text-emerald-800'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tab: Bahan / Kemasan / Label */}
              {(activeTab === 'bahan' ||
                activeTab === 'kemasan' ||
                activeTab === 'label') && (
                <>
                  {activeSimpleMaterials.length === 0 ? (
                    <p className="p-8 text-center text-base text-zinc-500">
                      Belum ada data pada kategori ini.
                    </p>
                  ) : (
                    <>
                      {/* Mobile */}
                      <ul className="divide-y divide-zinc-100 md:hidden">
                        {activeSimpleMaterials.map((row) => (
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
                                {activeTab === 'bahan' &&
                                  bahanNearestExpiry.get(row.kode) &&
                                  ` · Exp ${bahanNearestExpiry.get(row.kode)}`}
                              </span>
                              <StatusBadge status={row.status} />
                            </div>
                          </li>
                        ))}
                      </ul>

                      {/* Desktop */}
                      <div className="hidden overflow-x-auto md:block">
                        <table className="w-full text-left text-base">
                          <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                            <tr>
                              <th className="px-6 py-4 font-semibold">
                                Nama Barang
                              </th>
                              <th className="px-4 py-4 text-right font-semibold">
                                Sisa
                              </th>
                              <th className="px-4 py-4 text-right font-semibold">
                                Minimum
                              </th>
                              <th className="px-4 py-4 font-semibold">
                                Satuan
                              </th>
                              {activeTab === 'bahan' ? (
                                <th className="px-4 py-4 font-semibold">
                                  Kedaluwarsa Terdekat
                                </th>
                              ) : (
                                <th className="px-4 py-4 text-right font-semibold">
                                  Rusak
                                </th>
                              )}
                              <th className="px-6 py-4 font-semibold">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100">
                            {activeSimpleMaterials.map((row) => (
                              <tr
                                key={row.kode}
                                className="transition hover:bg-emerald-50/35"
                              >
                                <td className="px-6 py-4 font-medium text-zinc-900">
                                  {row.nama}
                                </td>
                                <td className="px-4 py-4 text-right font-bold tabular-nums text-zinc-900">
                                  {formatNumberId(row.sisa)}
                                </td>
                                <td className="px-4 py-4 text-right tabular-nums text-zinc-500">
                                  {formatNumberId(row.stok_minimum)}
                                </td>
                                <td className="px-4 py-4 text-sm text-zinc-500">
                                  {row.satuan}
                                </td>
                                {activeTab === 'bahan' ? (
                                  <td className="px-4 py-4 text-sm tabular-nums text-zinc-600">
                                    {bahanNearestExpiry.get(row.kode) ?? '—'}
                                  </td>
                                ) : (
                                  <td className="px-4 py-4 text-right tabular-nums text-zinc-600">
                                    {formatNumberId(row.total_rusak)}
                                  </td>
                                )}
                                <td className="px-6 py-4">
                                  <StatusBadge status={row.status} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </>
              )}

              {/* Tab: Produk per Batch */}
              {activeTab === 'produk' && (
                <div>
                  <div className="flex flex-wrap gap-2.5 border-b border-zinc-100 px-5 py-4 sm:px-6">
                    <select
                      aria-label="Filter status batch"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="min-h-[42px] rounded-full border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="semua">Semua status</option>
                      <option value="Expired">Kedaluwarsa</option>
                      <option value="Mendekati expired">
                        Mendekati kedaluwarsa
                      </option>
                      <option value="Aman">Aman</option>
                      <option value="Habis">Habis</option>
                    </select>

                    <select
                      aria-label="Filter varian produk"
                      value={produkFilter}
                      onChange={(e) => setProdukFilter(e.target.value)}
                      className="min-h-[42px] rounded-full border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="semua">Semua produk</option>
                      {data.daftarProduk.map((p) => (
                        <option key={p.kode_produk} value={p.kode_produk}>
                          {p.nama_produk}
                        </option>
                      ))}
                    </select>
                  </div>

                  {data.produkBatch.length === 0 ? (
                    <p className="p-8 text-center text-base text-zinc-500">
                      Tidak ada batch yang sesuai dengan filter.
                    </p>
                  ) : (
                    <>
                      {/* Mobile */}
                      <ul className="divide-y divide-zinc-100 md:hidden">
                        {data.produkBatch.map((b) => (
                          <li key={b.kode_batch} className="space-y-2 p-5">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <Link
                                  href={`/batches/${encodeURIComponent(b.kode_batch)}`}
                                  className="font-mono text-base font-bold text-[#155E3E] hover:underline"
                                >
                                  {b.kode_batch}
                                </Link>
                                <p className="text-sm text-zinc-600">
                                  {b.nama_produk}
                                </p>
                              </div>
                              <StatusBadge status={b.status} />
                            </div>
                            <div className="flex items-center justify-between text-sm text-zinc-500">
                              <span className="tabular-nums">
                                Sisa{' '}
                                <strong className="text-zinc-900">
                                  {b.sisa} pcs
                                </strong>{' '}
                                (Exp {formatDateId(b.tanggal_expired)})
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>

                      {/* Desktop */}
                      <div className="hidden overflow-x-auto md:block">
                        <table className="w-full text-left text-base">
                          <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                            <tr>
                              <th className="px-6 py-4 font-semibold">
                                Kode Batch
                              </th>
                              <th className="px-4 py-4 font-semibold">
                                Produk
                              </th>
                              <th className="px-4 py-4 text-right font-semibold">
                                Produksi
                              </th>
                              <th className="px-4 py-4 text-right font-semibold">
                                Keluar
                              </th>
                              <th className="px-4 py-4 text-right font-semibold">
                                Sisa (pcs)
                              </th>
                              <th className="px-4 py-4 font-semibold">
                                Kedaluwarsa
                              </th>
                              <th className="px-6 py-4 font-semibold">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100">
                            {data.produkBatch.map((b) => (
                              <tr
                                key={b.kode_batch}
                                className="transition hover:bg-emerald-50/35"
                              >
                                <td className="px-6 py-4 font-mono font-semibold">
                                  <Link
                                    href={`/batches/${encodeURIComponent(b.kode_batch)}`}
                                    className="text-[#155E3E] hover:underline"
                                  >
                                    {b.kode_batch}
                                  </Link>
                                </td>
                                <td className="px-4 py-4 text-zinc-700">
                                  {b.nama_produk}
                                </td>
                                <td className="px-4 py-4 text-right tabular-nums text-zinc-500">
                                  {b.jumlah_diproduksi}
                                </td>
                                <td className="px-4 py-4 text-right tabular-nums text-zinc-500">
                                  {b.jumlah_keluar}
                                </td>
                                <td className="px-4 py-4 text-right font-bold tabular-nums text-zinc-900">
                                  {b.sisa}
                                </td>
                                <td className="px-4 py-4 text-sm tabular-nums text-zinc-600">
                                  {formatDateId(b.tanggal_expired)}
                                </td>
                                <td className="px-6 py-4">
                                  <StatusBadge status={b.status} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Tab: Perlengkapan */}
              {activeTab === 'perlengkapan' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-100 px-5 py-4 sm:px-6">
                    <select
                      aria-label="Filter kategori perlengkapan"
                      value={kategoriPerlengkapan}
                      onChange={(e) => setKategoriPerlengkapan(e.target.value)}
                      className="min-h-[42px] rounded-full border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="semua">Semua kategori</option>
                      <option value="APD/higiene">APD/higiene</option>
                      <option value="pendukung produksi">
                        Pendukung produksi
                      </option>
                    </select>

                    <Link
                      href="/perlengkapan"
                      className="inline-flex min-h-[42px] items-center rounded-full border border-emerald-200 bg-white px-4 text-sm font-semibold text-[#155E3E] hover:bg-emerald-50"
                    >
                      Kelola perlengkapan
                    </Link>
                  </div>

                  {data.perlengkapan.length === 0 ? (
                    <p className="p-8 text-center text-base text-zinc-500">
                      Belum ada data perlengkapan untuk kategori ini.
                    </p>
                  ) : (
                    <>
                      {/* Mobile */}
                      <ul className="divide-y divide-zinc-100 md:hidden">
                        {data.perlengkapan.map((item) => (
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
                      <div className="hidden overflow-x-auto md:block">
                        <table className="w-full text-left text-base">
                          <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                            <tr>
                              <th className="px-6 py-4 font-semibold">
                                Perlengkapan
                              </th>
                              <th className="px-4 py-4 font-semibold">
                                Kategori
                              </th>
                              <th className="px-4 py-4 text-right font-semibold">
                                Sisa
                              </th>
                              <th className="px-4 py-4 text-right font-semibold">
                                Minimum
                              </th>
                              <th className="px-4 py-4 font-semibold">
                                Satuan
                              </th>
                              <th className="px-6 py-4 font-semibold">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100">
                            {data.perlengkapan.map((item) => (
                              <tr
                                key={item.kode_perlengkapan}
                                className="transition hover:bg-emerald-50/35"
                              >
                                <td className="px-6 py-4 font-medium text-zinc-900">
                                  {item.nama_perlengkapan}
                                </td>
                                <td className="px-4 py-4 text-sm text-zinc-600">
                                  {item.kategori.toLowerCase() === 'apd/higiene'
                                    ? 'APD / Higiene'
                                    : item.kategori.toLowerCase() ===
                                        'pendukung produksi'
                                      ? 'Pendukung produksi'
                                      : item.kategori}
                                </td>
                                <td className="px-4 py-4 text-right font-bold tabular-nums text-zinc-900">
                                  {formatNumberId(item.sisa)}
                                </td>
                                <td className="px-4 py-4 text-right tabular-nums text-zinc-500">
                                  {formatNumberId(item.stok_minimum)}
                                </td>
                                <td className="px-4 py-4 text-sm text-zinc-500">
                                  {item.satuan}
                                </td>
                                <td className="px-6 py-4">
                                  <StatusBadge status={item.status} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
