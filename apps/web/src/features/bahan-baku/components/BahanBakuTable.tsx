'use client';

import { useEffect, useMemo, useState } from 'react';
import { ListFilter, Search } from 'lucide-react';
import { ShowMoreControl } from '@/components/ShowMoreControl';
import { StatusBadge } from '@/components/StatusBadge';
import { formatNumberId } from '../rules';
import type { BahanSummaryRow } from '../types';

export type FilterTab = 'semua' | 'menipis' | 'habis' | 'kedaluwarsa';
type Urutan = 'terbaru' | 'terlama' | 'sedikit' | 'nama' | 'nama-za';
type Kedaluwarsa = 'semua' | 'mendekati' | 'kedaluwarsa';

// Jumlah baris sebelum tombol "Tampilkan semua" ditekan
const BARIS_AWAL = 10;

// Tanggal terakhir ada stok masuk atau hitung ulang
const waktuUbah = (row: BahanSummaryRow) =>
  Math.max(
    0,
    ...[row.last_masuk?.tanggal, row.last_penyesuaian?.tanggal].map((t) =>
      t ? new Date(t).getTime() : 0,
    ),
  );

interface BahanBakuTableProps {
  rows: BahanSummaryRow[];
  canAddStock: boolean;
  canAdjust: boolean;
  actions?: React.ReactNode;
  onOpenStokMasuk: (kodeBahan: string) => void;
  onOpenHitungUlang: (kodeBahan: string) => void;
  onOpenBuangKedaluwarsa: (kodeBahan: string) => void;
  onOpenDetail: (kodeBahan: string) => void;
}

function getExpiredQty(row: BahanSummaryRow): number {
  if (row.stok_kedaluwarsa !== undefined) {
    return row.stok_kedaluwarsa;
  }
  return row.sisa > 0 && row.expiry_status === 'kedaluwarsa' ? row.sisa : 0;
}

export function BahanBakuTable({
  rows,
  canAddStock,
  canAdjust,
  actions,
  onOpenStokMasuk,
  onOpenHitungUlang,
  onOpenBuangKedaluwarsa,
  onOpenDetail,
}: BahanBakuTableProps) {
  const [activeFilter, setActiveFilter] = useState<FilterTab>('semua');
  const [searchQuery, setSearchQuery] = useState('');

  const [urutan, setUrutan] = useState<Urutan>('terbaru');
  const [rentang, setRentang] = useState('semua'); // 'semua' atau jumlah hari
  const [kedaluwarsa, setKedaluwarsa] = useState<Kedaluwarsa>('semua');
  const [filterTerbuka, setFilterTerbuka] = useState(false);
  const [visibleCount, setVisibleCount] = useState(BARIS_AWAL);

  // Sync search input when navigated from AppShell global search (?search=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const initial = new URLSearchParams(window.location.search)
      .get('search')
      ?.trim();
    if (initial) {
      setSearchQuery(initial);
      setActiveFilter('semua');
      setKedaluwarsa('semua');
      setRentang('semua');
      window.history.replaceState({}, '', '/bahan-baku');
    }
  }, []);

  useEffect(() => {
    const handleGlobalSearch = (event: Event) => {
      const detail = (event as CustomEvent<{ search?: string }>).detail;
      if (detail?.search) {
        setSearchQuery(detail.search);
        setActiveFilter('semua');
        setKedaluwarsa('semua');
        setRentang('semua');
      }
    };
    window.addEventListener('icare:bahan-baku-search', handleGlobalSearch);
    return () =>
      window.removeEventListener('icare:bahan-baku-search', handleGlobalSearch);
  }, []);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const batasWaktu =
      rentang === 'semua' ? null : new Date().setHours(0, 0, 0, 0) - (Number(rentang) - 1) * 86_400_000;

    const hasil = rows.filter((row) => {
      if (
        q !== '' &&
        !row.nama_bahan.toLowerCase().includes(q) &&
        !row.kode_bahan.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (activeFilter === 'menipis' && row.status !== 'Stok menipis') return false;
      if (activeFilter === 'habis' && row.status !== 'Habis') return false;
      if (activeFilter === 'kedaluwarsa' && getExpiredQty(row) <= 0) return false;
      if (kedaluwarsa !== 'semua' && (row.sisa <= 0 || row.expiry_status !== kedaluwarsa)) return false;
      return batasWaktu === null || waktuUbah(row) >= batasWaktu;
    });

    return hasil.sort((a, b) => {
      if (urutan === 'terlama') return waktuUbah(a) - waktuUbah(b);
      if (urutan === 'sedikit') return a.sisa - b.sisa;
      if (urutan === 'nama') return a.nama_bahan.localeCompare(b.nama_bahan);
      if (urutan === 'nama-za') return b.nama_bahan.localeCompare(a.nama_bahan);
      return waktuUbah(b) - waktuUbah(a);
    });
  }, [rows, activeFilter, searchQuery, urutan, rentang, kedaluwarsa]);

  useEffect(() => {
    setVisibleCount(BARIS_AWAL);
  }, [activeFilter, searchQuery, urutan, rentang, kedaluwarsa]);

  const rowsTampil = filteredRows.slice(0, visibleCount);
  const filterAktif = urutan !== 'terbaru' || rentang !== 'semua' || kedaluwarsa !== 'semua';

  const counts = useMemo(() => {
    return {
      semua: rows.length,
      menipis: rows.filter((r) => r.status === 'Stok menipis').length,
      habis: rows.filter((r) => r.status === 'Habis').length,
      kedaluwarsa: rows.filter((r) => getExpiredQty(r) > 0).length,
    };
  }, [rows]);

  return (
    <div className="flex flex-col gap-4">
      {/* Filter, pencarian, dan aksi */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="group" aria-label="Filter status stok" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {(
            [
              { key: 'semua', label: 'Semua', mobileLabel: 'Semua', count: counts.semua },
              { key: 'menipis', label: 'Stok Menipis', mobileLabel: 'Menipis', count: counts.menipis },
              { key: 'habis', label: 'Habis', mobileLabel: 'Habis', count: counts.habis },
              { key: 'kedaluwarsa', label: 'Kedaluwarsa', mobileLabel: 'Kedaluwarsa', count: counts.kedaluwarsa },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              aria-pressed={activeFilter === tab.key}
              onClick={() => setActiveFilter(tab.key)}
              className={`min-h-[44px] inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-full border px-3 sm:px-4 text-sm sm:text-base transition ${
                activeFilter === tab.key
                  ? 'font-semibold bg-[#155E3E] border-[#155E3E] text-white'
                  : 'font-medium bg-white border-zinc-200 text-zinc-700 hover:border-emerald-200 hover:text-[#155E3E]'
              }`}
            >
              <span className="sm:hidden">{tab.mobileLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
              {tab.key !== 'semua' && tab.count > 0 && ` (${tab.count})`}
            </button>
          ))}
        </div>

        <div className="flex w-full items-center gap-2 lg:w-auto">
          <div className="relative flex-1 min-w-0 lg:w-64 lg:flex-none">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#556B65]" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Cari bahan baku"
              placeholder="Cari bahan baku..."
              className="w-full min-h-[44px] rounded-full border border-zinc-200 bg-white pl-11 pr-4 py-2 text-base text-zinc-900 placeholder:text-zinc-500 focus:border-[#155E3E] focus:outline-none"
            />
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              aria-label="Filter dan urutan"
              title="Filter dan urutan"
              aria-expanded={filterTerbuka}
              onClick={() => setFilterTerbuka(!filterTerbuka)}
              className={`h-11 min-h-[44px] cursor-pointer px-4 flex items-center justify-center gap-2 text-sm sm:text-base font-semibold rounded-full border transition ${
                filterAktif ? 'bg-[#155E3E] border-[#155E3E] text-white' : 'bg-white border-zinc-200 text-zinc-900 hover:bg-zinc-50'
              }`}
            >
              <ListFilter className="h-5 w-5" aria-hidden="true" />
              Filter
            </button>

            {filterTerbuka && (
              <>
                {/* Klik di luar kotak untuk menutup */}
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setFilterTerbuka(false)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 mt-2 z-50 w-[min(18rem,calc(100vw-2rem))] space-y-4 rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-xl">
                  <label className="block text-sm font-semibold text-zinc-900">
                    Urutan
                    <select value={urutan} onChange={(e) => setUrutan(e.target.value as Urutan)} className="mt-1.5 min-h-[42px] w-full rounded-2xl border border-zinc-200 bg-white px-3 text-sm font-normal text-zinc-900 focus:border-[#155E3E] focus:outline-none">
                      <option value="terbaru">Terbaru diubah</option>
                      <option value="terlama">Terlama diubah</option>
                      <option value="sedikit">Sisa paling sedikit</option>
                      <option value="nama">Nama A–Z</option>
                      <option value="nama-za">Nama Z–A</option>
                    </select>
                  </label>
                  <label className="block text-sm font-semibold text-zinc-900">
                    Waktu diubah
                    <select value={rentang} onChange={(e) => setRentang(e.target.value)} className="mt-1.5 min-h-[42px] w-full rounded-2xl border border-zinc-200 bg-white px-3 text-sm font-normal text-zinc-900 focus:border-[#155E3E] focus:outline-none">
                      <option value="semua">Kapan saja</option>
                      <option value="1">Hari ini</option>
                      <option value="7">7 hari terakhir</option>
                      <option value="30">30 hari terakhir</option>
                    </select>
                  </label>
                  <label className="block text-sm font-semibold text-zinc-900">
                    Kedaluwarsa
                    <select value={kedaluwarsa} onChange={(e) => setKedaluwarsa(e.target.value as Kedaluwarsa)} className="mt-1.5 min-h-[42px] w-full rounded-2xl border border-zinc-200 bg-white px-3 text-sm font-normal text-zinc-900 focus:border-[#155E3E] focus:outline-none">
                      <option value="semua">Semua</option>
                      <option value="mendekati">Mendekati kedaluwarsa</option>
                      <option value="kedaluwarsa">Sudah kedaluwarsa</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setUrutan('terbaru');
                      setRentang('semua');
                      setKedaluwarsa('semua');
                    }}
                    className="min-h-[42px] w-full cursor-pointer rounded-full border border-zinc-200 bg-white text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
                  >
                    Reset filter
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterTerbuka(false)}
                    className="min-h-[42px] w-full cursor-pointer rounded-full bg-[#155E3E] text-sm font-semibold text-white transition hover:bg-[#104A31]"
                  >
                    Selesai
                  </button>
                </div>
              </>
            )}
          </div>
          {actions}
        </div>
      </div>

      {/* Tabel Bahan Baku */}
      <div className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
        {/* Mobile card list to avoid horizontal clipping on narrow screens */}
        <div className="divide-y divide-[#E1E8E4] lg:hidden">
          {rowsTampil.length === 0 ? (
            <p className="px-6 py-10 text-center text-base text-[#556B65]">
              Tidak ada bahan baku yang cocok.
            </p>
          ) : (
            rowsTampil.map((row) => {
              const expiredQty = getExpiredQty(row);
              const layakQty =
                row.stok_layak_pakai ?? Math.max(0, row.sisa - expiredQty);
              return (
              <article key={row.kode_bahan} className={`flex flex-col gap-3 p-4 ${expiredQty > 0 ? 'bg-rose-50/40' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-lg font-semibold text-[#172B27] break-words">
                      {row.nama_bahan}
                    </div>
                    <span className="text-sm font-semibold text-[#556B65]">
                      {row.kode_bahan}
                    </span>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-xl font-bold tabular-nums text-[#172B27] whitespace-nowrap">
                      {formatNumberId(row.sisa)} {row.satuan}
                    </div>
                    <div className="mt-1 flex flex-wrap justify-end gap-1">
                      <StatusBadge status={row.status} />
                      {expiredQty > 0 && (
                        <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                          Kedaluwarsa
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {expiredQty > 0 && (
                  <p className="rounded-xl border border-rose-200/80 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                    Layak pakai: {formatNumberId(layakQty)} {row.satuan} ·{' '}
                    <span className="font-bold">
                      Kedaluwarsa: {formatNumberId(expiredQty)} {row.satuan}
                    </span>
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[#F5F7F5] px-3 py-2 text-sm tabular-nums text-[#556B65]">
                  <span>
                    Masuk{' '}
                    <strong className="font-semibold text-[#172B27]">
                      {formatNumberId(row.total_masuk)} {row.satuan}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Terpakai{' '}
                    <strong className="font-semibold text-[#172B27]">
                      {formatNumberId(row.total_terpakai)} {row.satuan}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Rusak{' '}
                    <strong className="font-semibold text-[#172B27]">
                      {formatNumberId(row.total_rusak)} {row.satuan}
                    </strong>
                  </span>
                </div>

                <div className="flex flex-col gap-2 pt-0.5">
                  {canAdjust && expiredQty > 0 && (
                    <button
                      type="button"
                      onClick={() => onOpenBuangKedaluwarsa(row.kode_bahan)}
                      className="min-h-[44px] w-full cursor-pointer rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
                    >
                      Buang Kedaluwarsa
                    </button>
                  )}
                  {canAddStock && (
                    <button
                      type="button"
                      onClick={() => onOpenStokMasuk(row.kode_bahan)}
                      className="min-h-[44px] w-full cursor-pointer rounded-full bg-[#155E3E] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#104A31]"
                    >
                      + Stok Masuk
                    </button>
                  )}
                  <div className={canAdjust ? 'grid grid-cols-2 gap-2' : 'flex'}>
                    {canAdjust && (
                      <button
                        type="button"
                        onClick={() => onOpenHitungUlang(row.kode_bahan)}
                        className="min-h-[44px] w-full cursor-pointer rounded-full border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50"
                      >
                        Hitung Ulang
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenDetail(row.kode_bahan)}
                      className="min-h-[44px] w-full cursor-pointer rounded-full border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50"
                    >
                      Riwayat
                    </button>
                  </div>
                </div>
              </article>
              );
            })
          )}
        </div>

        <div className="hidden overflow-auto lg:block">
          <table className="w-full min-w-[850px] border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="border-b border-[#E1E8E4] bg-[#F5F7F5] text-sm font-bold uppercase tracking-wider text-[#556B65]">
                <th scope="col" className="py-4 px-4 text-left">Bahan</th>
                <th scope="col" className="py-4 px-4 text-center">Total Masuk</th>
                <th scope="col" className="py-4 px-4 text-center">Terpakai</th>
                <th scope="col" className="py-4 px-4 text-center">Rusak</th>
                <th scope="col" className="py-4 px-4 text-center">Sisa</th>
                <th scope="col" className="py-4 px-4 text-center">Status</th>
                <th scope="col" className="py-4 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E8E4] text-base text-[#172B27]">
              {rowsTampil.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center">
                    Tidak ada bahan baku yang cocok.
                  </td>
                </tr>
              ) : (
                rowsTampil.map((row) => {
                  const expiredQty = getExpiredQty(row);
                  const layakQty =
                    row.stok_layak_pakai ?? Math.max(0, row.sisa - expiredQty);
                  return (
                  <tr
                    key={row.kode_bahan}
                    className={`transition-colors hover:bg-gray-100 ${expiredQty > 0 ? 'bg-rose-50/40' : ''}`}
                  >
                    <td className="py-5 px-4 text-left">
                      <div className="text-lg font-semibold">{row.nama_bahan}</div>
                      <span className="text-sm font-semibold text-[#556B65]">{row.kode_bahan}</span>
                    </td>
                    <td className="py-5 px-4 text-center tabular-nums whitespace-nowrap">
                      {formatNumberId(row.total_masuk)} {row.satuan}
                    </td>
                    <td className="py-5 px-4 text-center tabular-nums whitespace-nowrap text-[#556B65]">
                      {formatNumberId(row.total_terpakai)} {row.satuan}
                    </td>
                    <td className="py-5 px-4 text-center tabular-nums whitespace-nowrap text-[#556B65]">
                      {formatNumberId(row.total_rusak)} {row.satuan}
                    </td>
                    <td className="py-5 px-4 text-center tabular-nums whitespace-nowrap">
                      <div className="text-xl font-bold">
                        {formatNumberId(row.sisa)} {row.satuan}
                      </div>
                      {expiredQty > 0 && (
                        <div className="mt-0.5 text-xs font-medium leading-tight">
                          <span className="text-[#155E3E]">
                            Layak pakai: {formatNumberId(layakQty)} {row.satuan}
                          </span>
                          <br />
                          <span className="font-semibold text-rose-700">
                            Kedaluwarsa: {formatNumberId(expiredQty)} {row.satuan}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-5 px-2 xl:px-4 text-center tabular-nums whitespace-nowrap">
                      <div className="flex flex-col items-center gap-1">
                        <StatusBadge status={row.status} />
                        {expiredQty > 0 && (
                          <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                            Kedaluwarsa
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-5 px-2 text-center">
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {canAdjust && expiredQty > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenBuangKedaluwarsa(row.kode_bahan)}
                            className="min-h-[40px] cursor-pointer whitespace-nowrap rounded-full border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
                          >
                            Buang Kedaluwarsa
                          </button>
                        )}
                        {canAddStock && (
                          <button type="button" onClick={() => onOpenStokMasuk(row.kode_bahan)} className="min-h-[40px] cursor-pointer whitespace-nowrap rounded-full bg-[#155E3E] px-4 text-sm font-semibold text-white transition hover:bg-[#104A31]">
                            + Stok Masuk
                          </button>
                        )}
                        {canAdjust && (
                          <button type="button" onClick={() => onOpenHitungUlang(row.kode_bahan)} className="min-h-[40px] cursor-pointer whitespace-nowrap rounded-full border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50">
                            Hitung Ulang
                          </button>
                        )}
                        <button type="button" onClick={() => onOpenDetail(row.kode_bahan)} className="min-h-[40px] cursor-pointer whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50/50 px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50">
                          Riwayat
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <ShowMoreControl
          shownCount={rowsTampil.length}
          totalCount={filteredRows.length}
          pageSize={BARIS_AWAL}
          itemLabel="bahan baku"
          onShowMore={() => setVisibleCount((prev) => prev + BARIS_AWAL)}
          onShowLess={() => setVisibleCount(BARIS_AWAL)}
        />
      </div>
    </div>
  );
}