'use client';

import { useMemo, useState } from 'react';
import { ListFilter, Search } from 'lucide-react';
import { formatNumberId } from '../rules';
import type { BahanSummaryRow } from '../types';

export type FilterTab = 'semua' | 'menipis' | 'habis';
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
  onOpenDetail: (kodeBahan: string) => void;
}

export function BahanBakuTable({
  rows,
  canAddStock,
  canAdjust,
  actions,
  onOpenStokMasuk,
  onOpenHitungUlang,
  onOpenDetail,
}: BahanBakuTableProps) {
  const [activeFilter, setActiveFilter] = useState<FilterTab>('semua');
  const [searchQuery, setSearchQuery] = useState('');

  const [urutan, setUrutan] = useState<Urutan>('terbaru');
  const [rentang, setRentang] = useState('semua'); // 'semua' atau jumlah hari
  const [kedaluwarsa, setKedaluwarsa] = useState<Kedaluwarsa>('semua');
  const [filterTerbuka, setFilterTerbuka] = useState(false);
  const [tampilSemua, setTampilSemua] = useState(false);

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

  const rowsTampil = tampilSemua ? filteredRows : filteredRows.slice(0, BARIS_AWAL);
  const filterAktif = urutan !== 'terbaru' || rentang !== 'semua' || kedaluwarsa !== 'semua';

  const counts = useMemo(() => {
    return {
      semua: rows.length,
      menipis: rows.filter((r) => r.status === 'Stok menipis').length,
      habis: rows.filter((r) => r.status === 'Habis').length,
    };
  }, [rows]);

  const bayangan =
    'shadow-[0_4px_16px_-2px_rgba(23,43,39,0.09),0_1px_4px_-1px_rgba(23,43,39,0.05)]';

  return (
    <div className="flex flex-col gap-4">
      {/* Filter, pencarian, dan aksi */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter status stok" className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'semua', label: 'Semua', count: counts.semua },
              { key: 'menipis', label: 'Stok Menipis', count: counts.menipis },
              { key: 'habis', label: 'Habis', count: counts.habis },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              aria-pressed={activeFilter === tab.key}
              onClick={() => setActiveFilter(tab.key)}
              className={`px-4 py-2 rounded-xl text-base border shadow-sm transition-colors ${
                activeFilter === tab.key
                  ? 'font-semibold bg-[#075B46] border-[#075B46] text-white'
                  : 'font-medium bg-white border-[#E1E8E4] text-[#556B65] hover:text-[#172B27] hover:bg-[#F5F7F5]'
              }`}
            >
              {tab.label}
              {tab.key !== 'semua' && tab.count > 0 && ` (${tab.count})`}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#556B65]" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Cari material"
              placeholder="Cari material..."
              className="w-full pl-11 pr-4 py-2 text-base rounded-xl border border-[#E1E8E4] bg-white text-[#172B27] placeholder:text-[#556B65] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#07966D]"
            />
          </div>

          <div className="relative">
            <button
              type="button"
              aria-label="Filter dan urutan"
              title="Filter dan urutan"
              aria-expanded={filterTerbuka}
              onClick={() => setFilterTerbuka(!filterTerbuka)}
              className={`w-11 h-11 flex items-center justify-center rounded-xl border shadow-sm ${
                filterAktif ? 'bg-[#075B46] border-[#075B46] text-white' : 'bg-white border-[#E1E8E4] text-[#172B27]'
              }`}
            >
              <ListFilter className="h-5 w-5" aria-hidden="true" />
            </button>

                        {filterTerbuka && (
              <>
                {/* Klik di luar kotak untuk menutup */}
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setFilterTerbuka(false)}
                  aria-hidden="true"
                />
                <div className={`absolute left-0 sm:left-auto sm:right-0 mt-2 z-50 w-72 space-y-4 rounded-xl border border-[#E1E8E4] bg-white p-4 ${bayangan}`}>
                  <label className="block text-base font-semibold">
                    Urutan
                    <select value={urutan} onChange={(e) => setUrutan(e.target.value as Urutan)} className="mt-1 w-full px-3 py-2 font-normal rounded-lg border border-[#E1E8E4] bg-white">
                      <option value="terbaru">Terbaru diubah</option>
                      <option value="terlama">Terlama diubah</option>
                      <option value="sedikit">Sisa paling sedikit</option>
                      <option value="nama">Nama A–Z</option>
                      <option value="nama-za">Nama Z–A</option>
                    </select>
                  </label>
                  <label className="block text-base font-semibold">
                    Waktu diubah
                    <select value={rentang} onChange={(e) => setRentang(e.target.value)} className="mt-1 w-full px-3 py-2 font-normal rounded-lg border border-[#E1E8E4] bg-white">
                      <option value="semua">Kapan saja</option>
                      <option value="1">Hari ini</option>
                      <option value="7">7 hari terakhir</option>
                      <option value="30">30 hari terakhir</option>
                    </select>
                  </label>
                  <label className="block text-base font-semibold">
                    Kedaluwarsa
                    <select value={kedaluwarsa} onChange={(e) => setKedaluwarsa(e.target.value as Kedaluwarsa)} className="mt-1 w-full px-3 py-2 font-normal rounded-lg border border-[#E1E8E4] bg-white">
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
                    className="w-full rounded-lg border border-[#075B46] py-2 text-base font-semibold text-[#075B46] hover:bg-gray-100"
                  >
                    Reset filter
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterTerbuka(false)}
                    className="w-full rounded-lg bg-[#075B46] py-2 text-base font-semibold text-white hover:bg-[#07966D]"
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
      <div className={`overflow-hidden rounded-2xl border border-[#E1E8E4] bg-white ${bayangan}`}>
        {/* Scroll atas-bawah hanya aktif setelah "Tampilkan semua" */}
        <div className={`overflow-auto ${tampilSemua ? 'max-h-[70vh]' : ''}`}>
          <table className="w-full min-w-[1000px] border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="border-b border-[#E1E8E4] bg-[#F5F7F5] text-sm font-bold uppercase tracking-wider text-[#556B65]">
                <th scope="col" className="py-4 px-2 xl:px-4 text-center">Material</th>
                <th scope="col" className="py-4 px-2 xl:px-4 text-center">Masuk</th>
                <th scope="col" className="py-4 px-2 xl:px-4 text-center">Terpakai</th>
                <th scope="col" className="py-4 px-2 xl:px-4 text-center">Rusak</th>
                <th scope="col" className="py-4 px-2 xl:px-4 text-center">Sisa</th>
                <th scope="col" className="py-4 px-2 xl:px-4 text-center">Minimum</th>
                <th scope="col" className="py-4 px-2 xl:px-4 text-center">Status</th>
                <th scope="col" className="py-4 px-2 xl:px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E8E4] text-base text-[#172B27]">
              {rowsTampil.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center">
                    Tidak ada bahan baku yang cocok.
                  </td>
                </tr>
              ) : (
                rowsTampil.map((row) => (
                  <tr key={row.kode_bahan} className="transition-colors hover:bg-gray-100">
                    <td className="py-5 px-2 xl:px-4 text-center">
                      <div className="font-semibold">{row.nama_bahan}</div>
                      <span className="text-sm font-semibold text-[#556B65]">{row.kode_bahan}</span>
                    </td>
                    <td className="py-5 px-2 xl:px-4 text-center tabular-nums whitespace-nowrap">{formatNumberId(row.total_masuk)}</td>
                    <td className="py-5 px-2 xl:px-4 text-center tabular-nums whitespace-nowrap">{formatNumberId(row.total_terpakai)}</td>
                    <td className="py-5 px-2 xl:px-4 text-center tabular-nums whitespace-nowrap text-[#556B65]">{formatNumberId(row.total_rusak)}</td>
                    <td className="py-5 px-2 xl:px-4 text-center tabular-nums whitespace-nowrap font-bold">
                      {formatNumberId(row.sisa)} {row.satuan}
                    </td>
                    <td className="py-5 px-2 xl:px-4 text-center tabular-nums whitespace-nowrap text-[#556B65]">
                      {formatNumberId(row.stok_minimum)} {row.satuan}
                    </td>
                    <td className="py-5 px-2 xl:px-4 text-center tabular-nums whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ${
                          row.status === 'Aman'
                            ? 'bg-[#E8F5F0] text-[#075B46]'
                            : row.status === 'Habis'
                              ? 'bg-[#FFDAD6] text-[#93000A]'
                              : 'bg-[#F5BD28] text-[#172B27]'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="py-5 px-2 text-center">
                      <div className="flex items-center justify-center gap-2">
                        {canAddStock && (
                          <button type="button" onClick={() => onOpenStokMasuk(row.kode_bahan)} className="whitespace-nowrap rounded-lg bg-[#075B46] px-3.5 py-2 font-semibold text-white hover:bg-[#07966D]">
                            + Stok
                          </button>
                        )}
                        {canAdjust && (
                          <button type="button" onClick={() => onOpenHitungUlang(row.kode_bahan)} className="whitespace-nowrap rounded-lg border border-[#172B27]/25 bg-white px-3.5 py-2 font-semibold hover:bg-[#F5F7F5]">
                            Hitung Ulang
                          </button>
                        )}
                        <button type="button" onClick={() => onOpenDetail(row.kode_bahan)} className="whitespace-nowrap rounded-lg border border-[#075B46]/30 bg-[#F5F7F5] px-3.5 py-2 font-semibold text-[#075B46] hover:bg-white">
                          Detail
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {filteredRows.length > BARIS_AWAL && (
          <div className="border-t border-[#E1E8E4] p-3 text-center">
            <button
              type="button"
              onClick={() => setTampilSemua(!tampilSemua)}
              className="rounded-xl border border-[#075B46] px-4 py-2 text-base font-semibold text-[#075B46] hover:bg-[#F5F7F5]"
            >
              {tampilSemua ? `Tampilkan ${BARIS_AWAL} terbaru` : `Tampilkan semua (${filteredRows.length})`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}