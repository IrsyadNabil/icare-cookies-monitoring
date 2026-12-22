'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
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
  priority: number; // 0 = kedaluwarsa (kritis), 1 = mendekati kedaluwarsa, 2 = stok menipis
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

  // Gabungkan semua item bermasalah, urut dari paling kritis (kedaluwarsa -> mendekati -> stok menipis)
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
        href: '#stok-utama',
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
        href: '#stok-utama',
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

  // Peta tanggal kedaluwarsa terdekat per kode bahan (untuk kolom kedaluwarsa terdekat di tabel Stok bahan)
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
      <div className="space-y-8">
        {/* 1. Header ringkas: judul + tanggal, 1 tombol utama hitam */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[#1D1D1F]">
              Beranda Stok
            </h1>
            <p className="mt-2 text-[16px] text-[#6E6E73]">
              {data
                ? formatDateId(data.meta.referenceDate)
                : 'Monitoring produksi Cookies Jagung'}
            </p>
          </div>

          <Link
            href="/perlengkapan?aksi=masuk"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#1D1D1F] px-6 text-[16px] font-semibold text-white hover:bg-black"
          >
            Catat Barang Masuk
          </Link>
        </section>

        {/* Loading State */}
        {loading && !data && (
          <section
            aria-live="polite"
            className="border-t border-[#E5E5E7] py-8 text-[16px] text-[#6E6E73]"
          >
            Memuat data stok...
          </section>
        )}

        {/* Error State */}
        {error && (
          <section
            role="alert"
            className="rounded-lg border border-[#E5E5E7] p-6"
          >
            <h2 className="text-[16px] font-semibold text-[#B91C1C]">
              Gagal memuat data beranda
            </h2>
            <p className="mt-2 text-[16px] text-[#1D1D1F]">{error}</p>
            <p className="mt-2 text-[14px] text-[#6E6E73]">
              Pastikan server backend berjalan di port 3001.
            </p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-lg border border-[#E5E5E7] bg-white px-4 text-[16px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
            >
              Coba lagi
            </button>
          </section>
        )}

        {data && (
          <>
            {/* 2. Satu baris ringkasan tipis (bukan 4 kartu besar) */}
            <section
              aria-label="Ringkasan stok"
              className="flex flex-wrap items-center gap-x-8 gap-y-2 border-y border-[#E5E5E7] py-4 text-[16px]"
            >
              <div className="flex items-baseline gap-2">
                <span className="text-[14px] text-[#6E6E73]">Sisa produk</span>
                <span className="font-semibold tabular-nums text-[#1D1D1F]">
                  {formatNumberId(data.ringkasan.totalSisaProduk)} pcs
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-[14px] text-[#6E6E73]">Stok menipis</span>
                <span
                  className={`font-semibold tabular-nums ${
                    data.ringkasan.totalItemStokMenipis > 0
                      ? 'text-[#92400E]'
                      : 'text-[#1D1D1F]'
                  }`}
                >
                  {data.ringkasan.totalItemStokMenipis} item
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-[14px] text-[#6E6E73]">
                  Mendekati kedaluwarsa
                </span>
                <span
                  className={`font-semibold tabular-nums ${
                    data.ringkasan.totalBatchMendekatiExpired > 0
                      ? 'text-[#92400E]'
                      : 'text-[#1D1D1F]'
                  }`}
                >
                  {data.ringkasan.totalBatchMendekatiExpired} batch
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-[14px] text-[#6E6E73]">Kedaluwarsa</span>
                <span
                  className={`font-semibold tabular-nums ${
                    data.ringkasan.totalBatchExpired > 0
                      ? 'text-[#B91C1C]'
                      : 'text-[#1D1D1F]'
                  }`}
                >
                  {data.ringkasan.totalBatchExpired} batch
                </span>
              </div>
            </section>

            {/* 3. Perlu tindakan: tabel ringkas, urut paling kritis */}
            <section aria-labelledby="heading-perlu-tindakan" className="space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2
                  id="heading-perlu-tindakan"
                  className="text-[20px] font-semibold tracking-tight text-[#1D1D1F]"
                >
                  Perlu tindakan
                </h2>
                <span className="text-[14px] tabular-nums text-[#6E6E73]">
                  {actionRows.length} item
                </span>
              </div>

              {actionRows.length === 0 ? (
                <p className="rounded-lg border border-[#E5E5E7] p-4 text-[16px] text-[#6E6E73]">
                  Semua stok dan produk dalam kondisi aman.
                </p>
              ) : (
                <>
                  {/* Daftar mobile (375px) tanpa scroll horizontal */}
                  <ul className="divide-y divide-[#E5E5E7] border-y border-[#E5E5E7] md:hidden">
                    {actionRows.map((row) => (
                      <li key={row.id} className="py-4">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-[16px] font-semibold text-[#1D1D1F]">
                            {row.barang}
                          </p>
                          <p className="shrink-0 text-[16px] font-semibold tabular-nums text-[#1D1D1F]">
                            {row.sisa}
                          </p>
                        </div>
                        <div className="mt-2 flex items-baseline justify-between gap-2 text-[14px]">
                          <span
                            className={
                              row.statusLevel === 'kritis'
                                ? 'font-semibold text-[#B91C1C]'
                                : 'font-semibold text-[#92400E]'
                            }
                          >
                            {row.tindakan}
                          </span>
                          <span className="text-[#6E6E73]">
                            {row.batasAtauTanggal}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {/* Tabel desktop (1440px) */}
                  <div className="hidden md:block">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-[#E5E5E7] text-[14px] font-medium text-[#6E6E73]">
                          <th className="py-3 pr-6">Barang</th>
                          <th className="w-[140px] py-3 pr-8 text-right whitespace-nowrap">
                            Sisa
                          </th>
                          <th className="w-[180px] py-3 pr-6 whitespace-nowrap">
                            Batas/Tanggal
                          </th>
                          <th className="w-[210px] py-3 whitespace-nowrap">
                            Tindakan
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E5E7] text-[16px]">
                        {actionRows.map((row) => (
                          <tr key={row.id} className="hover:bg-[#FAFAFB]">
                            <td className="py-4 pr-6">
                              <div className="font-medium text-[#1D1D1F]">
                                {row.barang}
                              </div>
                              <div
                                className={`text-[14px] ${
                                  row.statusLevel === 'kritis'
                                    ? 'text-[#B91C1C]'
                                    : 'text-[#92400E]'
                                }`}
                              >
                                {row.subLabel}
                              </div>
                            </td>
                            <td className="py-4 pr-8 text-right font-semibold tabular-nums text-[#1D1D1F] whitespace-nowrap">
                              {row.sisa}
                            </td>
                            <td className="py-4 pr-6 text-[#6E6E73] tabular-nums whitespace-nowrap">
                              {row.batasAtauTanggal}
                            </td>
                            <td className="py-4 whitespace-nowrap">
                              <span
                                className={`font-semibold ${
                                  row.statusLevel === 'kritis'
                                    ? 'text-[#B91C1C]'
                                    : 'text-[#92400E]'
                                }`}
                              >
                                {row.tindakan}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>

            {/* 4. Stok bahan (dan tab akses ke Produk Jual lebih dulu, Perlengkapan, Kemasan, Label) */}
            <section
              id="stok-utama"
              aria-labelledby="heading-stok-bahan"
              className="space-y-4"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <h2
                  id="heading-stok-bahan"
                  className="text-[20px] font-semibold tracking-tight text-[#1D1D1F]"
                >
                  {activeTab === 'bahan' && 'Stok bahan'}
                  {activeTab === 'produk' && 'Produk per batch (Jual lebih dulu)'}
                  {activeTab === 'perlengkapan' && 'Perlengkapan habis pakai'}
                  {activeTab === 'kemasan' && 'Kemasan kosong'}
                  {activeTab === 'label' && 'Label'}
                </h2>

                <div
                  role="tablist"
                  aria-label="Pilih kategori stok"
                  className="flex flex-wrap gap-2"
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
                        className={`min-h-[44px] rounded-lg px-4 text-[14px] font-semibold transition-colors ${
                          active
                            ? 'border border-[#1D1D1F] bg-[#F5F5F7] text-[#1D1D1F]'
                            : 'border border-[#E5E5E7] bg-white text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tab: Stok Bahan / Kemasan / Label */}
              {(activeTab === 'bahan' ||
                activeTab === 'kemasan' ||
                activeTab === 'label') && (
                <>
                  {activeSimpleMaterials.length === 0 ? (
                    <p className="rounded-lg border border-[#E5E5E7] p-4 text-[16px] text-[#6E6E73]">
                      Belum ada data pada kategori ini.
                    </p>
                  ) : (
                    <>
                      {/* Mobile list (375px) */}
                      <ul className="divide-y divide-[#E5E5E7] border-y border-[#E5E5E7] md:hidden">
                        {activeSimpleMaterials.map((row) => (
                          <li key={row.kode} className="py-4">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="text-[16px] font-semibold text-[#1D1D1F]">
                                {row.nama}
                              </p>
                              <p className="shrink-0 text-[16px] font-semibold tabular-nums text-[#1D1D1F]">
                                {formatNumberId(row.sisa)} {row.satuan}
                              </p>
                            </div>
                            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 text-[14px]">
                              <span className="text-[#6E6E73] tabular-nums">
                                Min {formatNumberId(row.stok_minimum)}{' '}
                                {row.satuan}
                                {activeTab === 'bahan' &&
                                  bahanNearestExpiry.get(row.kode) &&
                                  ` · Kedaluwarsa ${bahanNearestExpiry.get(row.kode)}`}
                              </span>
                              <StatusBadge status={row.status} />
                            </div>
                          </li>
                        ))}
                      </ul>

                      {/* Desktop table (1440px) */}
                      <div className="hidden md:block">
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-[#E5E5E7] text-[14px] font-medium text-[#6E6E73]">
                              <th className="py-3 pr-6">Barang</th>
                              <th className="w-[120px] py-3 px-3 text-right whitespace-nowrap">
                                Sisa
                              </th>
                              <th className="w-[120px] py-3 px-3 text-right whitespace-nowrap">
                                Minimum
                              </th>
                              <th className="w-[90px] py-3 pl-3 pr-6 whitespace-nowrap">
                                Satuan
                              </th>
                              {activeTab === 'bahan' ? (
                                <th className="w-[190px] py-3 pr-6 whitespace-nowrap">
                                  Kedaluwarsa terdekat
                                </th>
                              ) : (
                                <th className="w-[120px] py-3 pr-8 text-right whitespace-nowrap">
                                  Rusak
                                </th>
                              )}
                              <th className="w-[140px] py-3 whitespace-nowrap">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5E5E7] text-[16px]">
                            {activeSimpleMaterials.map((row) => (
                              <tr key={row.kode} className="hover:bg-[#FAFAFB]">
                                <td className="py-4 pr-6 font-medium text-[#1D1D1F]">
                                  {row.nama}
                                </td>
                                <td className="py-4 px-3 text-right font-semibold tabular-nums text-[#1D1D1F] whitespace-nowrap">
                                  {formatNumberId(row.sisa)}
                                </td>
                                <td className="py-4 px-3 text-right tabular-nums text-[#6E6E73] whitespace-nowrap">
                                  {formatNumberId(row.stok_minimum)}
                                </td>
                                <td className="py-4 pl-3 pr-6 text-[14px] text-[#6E6E73] whitespace-nowrap">
                                  {row.satuan}
                                </td>
                                {activeTab === 'bahan' ? (
                                  <td className="py-4 pr-6 tabular-nums text-[#6E6E73] whitespace-nowrap">
                                    {bahanNearestExpiry.get(row.kode) ?? '-'}
                                  </td>
                                ) : (
                                  <td className="py-4 pr-8 text-right tabular-nums text-[#6E6E73] whitespace-nowrap">
                                    {formatNumberId(row.total_rusak)}
                                  </td>
                                )}
                                <td className="py-4 whitespace-nowrap">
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

              {/* Tab: Produk per Batch (Jual lebih dulu) */}
              {activeTab === 'produk' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <label htmlFor="filter-status-batch" className="sr-only">
                      Filter status batch
                    </label>
                    <select
                      id="filter-status-batch"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="min-h-[44px] rounded-lg border border-[#E5E5E7] bg-white px-4 text-[16px] text-[#1D1D1F]"
                    >
                      <option value="semua">Semua status</option>
                      <option value="Expired">Kedaluwarsa</option>
                      <option value="Mendekati expired">
                        Mendekati kedaluwarsa
                      </option>
                      <option value="Aman">Aman</option>
                      <option value="Habis">Habis</option>
                    </select>

                    <label htmlFor="filter-produk-batch" className="sr-only">
                      Filter produk
                    </label>
                    <select
                      id="filter-produk-batch"
                      value={produkFilter}
                      onChange={(e) => setProdukFilter(e.target.value)}
                      className="min-h-[44px] rounded-lg border border-[#E5E5E7] bg-white px-4 text-[16px] text-[#1D1D1F]"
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
                    <p className="rounded-lg border border-[#E5E5E7] p-4 text-[16px] text-[#6E6E73]">
                      Tidak ada batch yang sesuai dengan filter.
                    </p>
                  ) : (
                    <>
                      {/* Mobile list */}
                      <ul className="divide-y divide-[#E5E5E7] border-y border-[#E5E5E7] md:hidden">
                        {data.produkBatch.map((b) => (
                          <li key={b.kode_batch} className="py-4">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="text-[16px] font-semibold text-[#1D1D1F]">
                                {b.kode_batch}
                              </p>
                              <p className="shrink-0 text-[16px] font-semibold tabular-nums text-[#1D1D1F]">
                                {b.sisa} pcs
                              </p>
                            </div>
                            <p className="mt-1 text-[14px] text-[#6E6E73]">
                              {b.nama_produk} · Kedaluwarsa{' '}
                              {formatDateId(b.tanggal_expired)}
                            </p>
                            <div className="mt-2 flex items-baseline justify-between gap-2 text-[14px]">
                              <span className="text-[#6E6E73] tabular-nums">
                                Produksi {b.jumlah_diproduksi} · Keluar{' '}
                                {b.jumlah_keluar}
                              </span>
                              <StatusBadge status={b.status} />
                            </div>
                          </li>
                        ))}
                      </ul>

                      {/* Desktop table */}
                      <div className="hidden md:block">
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-[#E5E5E7] text-[14px] font-medium text-[#6E6E73]">
                              <th className="w-[170px] py-3 pr-6 whitespace-nowrap">
                                Batch
                              </th>
                              <th className="py-3 pr-6">Produk</th>
                              <th className="w-[110px] py-3 px-3 text-right whitespace-nowrap">
                                Produksi
                              </th>
                              <th className="w-[100px] py-3 px-3 text-right whitespace-nowrap">
                                Keluar
                              </th>
                              <th className="w-[110px] py-3 pl-3 pr-8 text-right whitespace-nowrap">
                                Sisa (pcs)
                              </th>
                              <th className="w-[150px] py-3 pr-6 whitespace-nowrap">
                                Kedaluwarsa
                              </th>
                              <th className="w-[190px] py-3 whitespace-nowrap">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5E5E7] text-[16px]">
                            {data.produkBatch.map((b) => (
                              <tr
                                key={b.kode_batch}
                                className="hover:bg-[#FAFAFB]"
                              >
                                <td className="py-4 pr-6 font-medium text-[#1D1D1F] whitespace-nowrap">
                                  {b.kode_batch}
                                </td>
                                <td className="py-4 pr-6 text-[#1D1D1F]">
                                  {b.nama_produk}
                                </td>
                                <td className="py-4 px-3 text-right tabular-nums text-[#6E6E73] whitespace-nowrap">
                                  {b.jumlah_diproduksi}
                                </td>
                                <td className="py-4 px-3 text-right tabular-nums text-[#6E6E73] whitespace-nowrap">
                                  {b.jumlah_keluar}
                                </td>
                                <td className="py-4 pl-3 pr-8 text-right font-semibold tabular-nums text-[#1D1D1F] whitespace-nowrap">
                                  {b.sisa}
                                </td>
                                <td className="py-4 pr-6 tabular-nums text-[#6E6E73] whitespace-nowrap">
                                  {formatDateId(b.tanggal_expired)}
                                </td>
                                <td className="py-4 whitespace-nowrap">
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
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label
                        htmlFor="filter-kat-perlengkapan"
                        className="sr-only"
                      >
                        Filter kategori perlengkapan
                      </label>
                      <select
                        id="filter-kat-perlengkapan"
                        value={kategoriPerlengkapan}
                        onChange={(e) => setKategoriPerlengkapan(e.target.value)}
                        className="min-h-[44px] rounded-lg border border-[#E5E5E7] bg-white px-4 text-[16px] text-[#1D1D1F]"
                      >
                        <option value="semua">Semua kategori</option>
                        <option value="APD/higiene">APD/higiene</option>
                        <option value="pendukung produksi">
                          Pendukung produksi
                        </option>
                      </select>
                    </div>

                    <Link
                      href="/perlengkapan"
                      className="inline-flex min-h-[44px] items-center rounded-lg border border-[#E5E5E7] bg-white px-4 text-[16px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
                    >
                      Kelola perlengkapan
                    </Link>
                  </div>

                  {data.perlengkapan.length === 0 ? (
                    <p className="rounded-lg border border-[#E5E5E7] p-4 text-[16px] text-[#6E6E73]">
                      Belum ada data perlengkapan untuk kategori ini.
                    </p>
                  ) : (
                    <>
                      {/* Mobile list */}
                      <ul className="divide-y divide-[#E5E5E7] border-y border-[#E5E5E7] md:hidden">
                        {data.perlengkapan.map((item) => (
                          <li key={item.kode_perlengkapan} className="py-4">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="text-[16px] font-semibold text-[#1D1D1F]">
                                {item.nama_perlengkapan}
                              </p>
                              <p className="shrink-0 text-[16px] font-semibold tabular-nums text-[#1D1D1F]">
                                {formatNumberId(item.sisa)} {item.satuan}
                              </p>
                            </div>
                            <div className="mt-2 flex items-baseline justify-between gap-2 text-[14px]">
                              <span className="text-[#6E6E73] tabular-nums">
                                Min {formatNumberId(item.stok_minimum)}{' '}
                                {item.satuan} · {item.kategori}
                              </span>
                              <StatusBadge status={item.status} />
                            </div>
                          </li>
                        ))}
                      </ul>

                      {/* Desktop table */}
                      <div className="hidden md:block">
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-[#E5E5E7] text-[14px] font-medium text-[#6E6E73]">
                              <th className="py-3 pr-6">Perlengkapan</th>
                              <th className="w-[200px] py-3 pr-6 whitespace-nowrap">
                                Kategori
                              </th>
                              <th className="w-[100px] py-3 px-3 text-right whitespace-nowrap">
                                Sisa
                              </th>
                              <th className="w-[100px] py-3 px-3 text-right whitespace-nowrap">
                                Minimum
                              </th>
                              <th className="w-[90px] py-3 pl-3 pr-6 whitespace-nowrap">
                                Satuan
                              </th>
                              <th className="w-[140px] py-3 whitespace-nowrap">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5E5E7] text-[16px]">
                            {data.perlengkapan.map((item) => (
                              <tr
                                key={item.kode_perlengkapan}
                                className="hover:bg-[#FAFAFB]"
                              >
                                <td className="py-4 pr-6 font-medium text-[#1D1D1F]">
                                  {item.nama_perlengkapan}
                                </td>
                                <td className="py-4 pr-6 text-[#6E6E73] whitespace-nowrap">
                                  {item.kategori.toLowerCase() === 'apd/higiene'
                                    ? 'APD / Higiene'
                                    : item.kategori.toLowerCase() ===
                                        'pendukung produksi'
                                      ? 'Pendukung produksi'
                                      : item.kategori}
                                </td>
                                <td className="py-4 px-3 text-right font-semibold tabular-nums text-[#1D1D1F] whitespace-nowrap">
                                  {formatNumberId(item.sisa)}
                                </td>
                                <td className="py-4 px-3 text-right tabular-nums text-[#6E6E73] whitespace-nowrap">
                                  {formatNumberId(item.stok_minimum)}
                                </td>
                                <td className="py-4 pl-3 pr-6 text-[14px] text-[#6E6E73] whitespace-nowrap">
                                  {item.satuan}
                                </td>
                                <td className="py-4 whitespace-nowrap">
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
