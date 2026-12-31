'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { gramDariNama } from '@cookies/shared';
import { useKonfirmasi } from '@/components/Konfirmasi';
import { ShowMoreControl } from '@/components/ShowMoreControl';
import { StatusBadge } from '@/components/StatusBadge';
import { useSessionQuery } from '@/features/auth';
import { createProdukKeluar } from '@/lib/api';
import {
  type BatchProduksi,
  fetchBatches,
  fetchProducts,
  formatTanggalID,
  type MasterProduk,
  type StatusBatch,
} from '@/lib/batches';
import { getTodayJakartaIso } from '@/lib/utils';

type StatusTabValue = 'aktif' | StatusBatch;

interface DisplayBatchRow {
  rowKey: string;
  kode_batch: string;
  kode_produk: string;
  nama_produk: string;
  jumlah_diproduksi: number;
  total_keluar: number;
  sisa_stok: number;
  tanggal_expired: string;
  sisa_hari: number;
  status: StatusBatch;
  hasilKemasanId?: number;
}

const PAGE_SIZE = 10;

const STATUS_TABS: { value: StatusTabValue; label: string }[] = [
  { value: 'aktif', label: 'Aktif' },
  { value: 'Aman', label: 'Aman' },
  { value: 'Mendekati expired', label: 'Mendekati kedaluwarsa' },
  { value: 'Expired', label: 'Kedaluwarsa' },
  { value: 'Habis', label: 'Habis' },
];

export function ProdukJadiSection() {
  const { data: user } = useSessionQuery();
  const canDispose =
    user?.peran === 'ADMIN' ||
    user?.peran === 'OPERATOR' ||
    user?.peran === 'PENGURUS';
  const [batches, setBatches] = useState<BatchProduksi[]>([]);
  const [produkOptions, setProdukOptions] = useState<MasterProduk[]>([]);
  const [produkError, setProdukError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusTabValue>('aktif');
  const [produkFilter, setProdukFilter] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [disposingKode, setDisposingKode] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { konfirmasi, dialogKonfirmasi } = useKonfirmasi();

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setProdukError(null);
    try {
      const [batchResult, productResult] = await Promise.allSettled([
        fetchBatches(),
        fetchProducts(),
      ]);

      if (batchResult.status === 'fulfilled') {
        setBatches(batchResult.value);
      } else {
        throw batchResult.reason;
      }

      if (productResult.status === 'fulfilled') {
        setProdukOptions(productResult.value);
      } else {
        setProdukOptions([]);
        setProdukError(
          productResult.reason instanceof Error
            ? productResult.reason.message
            : 'Daftar varian produk gagal dimuat.',
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengambil data batch dari server.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const displayRows = useMemo<DisplayBatchRow[]>(() => {
    return batches.flatMap((batch): DisplayBatchRow[] => {
      if (batch.hasil_kemasan && batch.hasil_kemasan.length > 0) {
        const sorted = [...batch.hasil_kemasan].sort((a, b) => {
          const ga = gramDariNama(a.nama_produk) ?? Number.POSITIVE_INFINITY;
          const gb = gramDariNama(b.nama_produk) ?? Number.POSITIVE_INFINITY;
          return ga !== gb ? ga - gb : a.id - b.id;
        });
        return sorted.map((h) => {
          const status: StatusBatch =
            h.sisa_kemasan <= 0
              ? 'Habis'
              : batch.sisa_hari <= 0
                ? 'Expired'
                : batch.sisa_hari <= 10
                  ? 'Mendekati expired'
                  : 'Aman';
          return {
            rowKey: `${batch.kode_batch}::${h.id}`,
            kode_batch: batch.kode_batch,
            kode_produk: h.kode_produk,
            nama_produk: h.nama_produk,
            jumlah_diproduksi: h.jumlah_kemasan,
            total_keluar: h.jumlah_keluar,
            sisa_stok: h.sisa_kemasan,
            tanggal_expired: batch.tanggal_expired,
            sisa_hari: batch.sisa_hari,
            status,
            hasilKemasanId: h.id,
          };
        });
      }
      return [
        {
          rowKey: batch.kode_batch,
          kode_batch: batch.kode_batch,
          kode_produk: batch.kode_produk,
          nama_produk: batch.produk?.nama_produk ?? batch.kode_produk,
          jumlah_diproduksi: batch.jumlah_diproduksi,
          total_keluar: batch.total_keluar,
          sisa_stok: batch.sisa_stok,
          tanggal_expired: batch.tanggal_expired,
          sisa_hari: batch.sisa_hari,
          status: batch.status,
          hasilKemasanId: undefined,
        },
      ];
    });
  }, [batches]);

  const counts = useMemo(() => {
    return displayRows.reduce(
      (acc, row) => {
        acc[row.status] = (acc[row.status] ?? 0) + 1;
        return acc;
      },
      { Aman: 0, 'Mendekati expired': 0, Expired: 0, Habis: 0 } as Record<
        StatusBatch,
        number
      >,
    );
  }, [displayRows]);

  const filteredBatches = useMemo(() => {
    return displayRows.filter((row) => {
      if (statusFilter === 'aktif') {
        if (row.status === 'Habis') return false;
      } else if (row.status !== statusFilter) {
        return false;
      }
      if (produkFilter && row.kode_produk !== produkFilter) {
        return false;
      }
      return true;
    });
  }, [displayRows, statusFilter, produkFilter]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [statusFilter, produkFilter]);

  const groupedBatches = useMemo(() => {
    const map = new Map<string, DisplayBatchRow[]>();
    for (const row of filteredBatches) {
      const list = map.get(row.kode_batch);
      if (list) list.push(row);
      else map.set(row.kode_batch, [row]);
    }
    return [...map.entries()].map(([kode_batch, rows]) => ({
      kode_batch,
      rows,
    }));
  }, [filteredBatches]);

  const visibleGroups = useMemo(
    () => groupedBatches.slice(0, visibleCount),
    [groupedBatches, visibleCount],
  );

  const totalPerluPerhatian = counts.Expired + counts['Mendekati expired'];

  async function handleMusnahkan(row: DisplayBatchRow) {
    if (row.sisa_stok <= 0) return;
    const tanggal = getTodayJakartaIso();
    const satuanLabel = row.hasilKemasanId !== undefined ? 'kemasan' : 'pcs';
    const setuju = await konfirmasi({
      judul: `Musnahkan batch kedaluwarsa ${row.kode_batch}?`,
      rincian: [
        ['Batch', row.kode_batch],
        ['Varian', row.nama_produk],
        ['Jumlah keluar', `${row.sisa_stok} ${satuanLabel}`],
        ['Tujuan', 'rusak (pemusnahan kedaluwarsa)'],
        ['Tanggal', formatTanggalID(`${tanggal}T00:00:00Z`)],
      ],
      catatan:
        `Sisa stok varian akan menjadi 0 ${satuanLabel} (status Habis) dan otomatis tercatat di Laporan Produk Keluar serta Laporan Kedaluwarsa & Pemusnahan.`,
    });
    if (!setuju) return;

    setDisposingKode(row.rowKey);
    setActionError(null);
    setActionMessage(null);
    try {
      await createProdukKeluar({
        tanggal,
        kode_batch: row.kode_batch,
        jumlah: row.sisa_stok,
        tujuan: 'rusak',
        id_hasil_kemasan: row.hasilKemasanId,
        keterangan: `Pemusnahan produk kedaluwarsa (tanggal kedaluwarsa ${formatTanggalID(row.tanggal_expired)})`,
      });
      setActionMessage(
        `Batch ${row.kode_batch} — ${row.nama_produk} (${row.sisa_stok} ${satuanLabel}) dicatat keluar sebagai produk rusak.`,
      );
      await loadData();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal mencatat pemusnahan batch kedaluwarsa.',
      );
    } finally {
      setDisposingKode(null);
    }
  }

  return (
    <>
      {dialogKonfirmasi}
      <div className="space-y-6">
        <section
          aria-label="Ringkasan status batch"
          className="grid grid-cols-2 gap-4 sm:grid-cols-4"
        >
          <div className="rounded-3xl bg-gradient-to-br from-[#0F5132] to-[#198754] p-5 text-white">
            <p className="text-sm font-medium text-emerald-100">Aman</p>
            <p className="mt-2 text-3xl font-bold tabular-nums">
              {counts.Aman}
            </p>
            <p className="mt-1 text-xs text-emerald-100/90">Batch siap jual</p>
          </div>
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-5">
            <p className="text-sm font-medium text-amber-700">
              Mendekati kedaluwarsa
            </p>
            <p className="mt-2 text-3xl font-bold tabular-nums text-zinc-900">
              {counts['Mendekati expired']}
            </p>
            <p className="mt-1 text-xs text-zinc-500">Prioritaskan keluar</p>
          </div>
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-5">
            <p className="text-sm font-medium text-rose-700">Kedaluwarsa</p>
            <p className="mt-2 text-3xl font-bold tabular-nums text-zinc-900">
              {counts.Expired}
            </p>
            <p className="mt-1 text-xs text-zinc-500">Perlu tindak lanjut</p>
          </div>
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-5">
            <p className="text-sm font-medium text-zinc-600">Habis</p>
            <p className="mt-2 text-3xl font-bold tabular-nums text-zinc-900">
              {counts.Habis}
            </p>
            <p className="mt-1 text-xs text-zinc-500">Stok sisa 0 pcs</p>
          </div>
        </section>

        {/* Peringatan D-08 */}
        {!loading && !error && totalPerluPerhatian > 0 && (
          <div
            role="alert"
            className={`rounded-2xl border px-5 py-4 text-base ${
              counts.Expired > 0
                ? 'border-rose-200 bg-rose-50 text-rose-950'
                : 'border-amber-200 bg-amber-50 text-amber-950'
            }`}
          >
            <span className="font-semibold">Perlu diperhatikan:</span>{' '}
            {counts.Expired > 0
              ? `${counts.Expired} batch kedaluwarsa tidak boleh dijual — segera musnahkan sebagai produk rusak`
              : ''}
            {counts.Expired > 0 && counts['Mendekati expired'] > 0
              ? ', serta '
              : ''}
            {counts['Mendekati expired'] > 0
              ? `${counts['Mendekati expired']} batch mendekati kedaluwarsa (prioritaskan urutan FEFO)`
              : ''}
            .
          </div>
        )}

        {actionMessage && (
          <div
            role="status"
            className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm font-medium text-emerald-900"
          >
            {actionMessage}
          </div>
        )}
        {actionError && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm font-medium text-rose-900"
          >
            {actionError}
          </div>
        )}

        {/* Filter cepat Status & Varian Produk */}
        <section className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Filter status batch"
            className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
          >
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.value;
              return (
                <button
                  key={tab.label}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab.value)}
                  className={`inline-flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-full px-4 text-base font-semibold whitespace-nowrap transition ${
                    active
                      ? 'bg-[#155E3E] text-white'
                      : 'border border-zinc-200 bg-white text-zinc-700 hover:border-emerald-200 hover:text-[#155E3E]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="w-full lg:w-72">
            <label htmlFor="filter-produk" className="sr-only">
              Filter varian produk
            </label>
            <select
              id="filter-produk"
              value={produkFilter}
              onChange={(e) => setProdukFilter(e.target.value)}
              className="h-[44px] w-full rounded-full border border-zinc-200 bg-white px-4 py-0 text-base leading-normal text-zinc-900 focus:border-emerald-600 focus:outline-none"
            >
              <option value="">Semua varian produk</option>
              {produkOptions.map((p) => (
                <option key={p.kode_produk} value={p.kode_produk}>
                  {p.kode_produk} — {p.nama_produk}
                </option>
              ))}
            </select>
            {produkError && (
              <p className="mt-1 text-xs text-rose-700">{produkError}</p>
            )}
          </div>
        </section>

        {/* Konten daftar batch */}
        {loading ? (
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-10 text-center text-base text-zinc-500">
            Memuat data batch...
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-base text-rose-900"
          >
            <p className="font-semibold">Gagal memuat daftar batch</p>
            <p className="mt-1">{error}</p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-full border border-rose-300 bg-white px-5 text-sm font-semibold text-rose-800 hover:bg-rose-100"
            >
              Coba lagi
            </button>
          </div>
        ) : filteredBatches.length === 0 ? (
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-10 text-center">
            <p className="text-base text-zinc-600">
              Tidak ada batch yang sesuai filter saat ini.
            </p>
            {(statusFilter !== 'aktif' || produkFilter) && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('aktif');
                  setProdukFilter('');
                }}
                className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-emerald-200 bg-white px-5 text-base font-medium text-emerald-800 hover:bg-emerald-50"
              >
                Reset filter
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Kartu ringkas untuk HP & tablet (dikelompokkan per kode batch) */}
            <div className="space-y-3 lg:hidden">
              {visibleGroups.map(({ kode_batch, rows }) => {
                const hasExpired = rows.some((r) => r.status === 'Expired');
                return (
                  <article
                    key={kode_batch}
                    className={`overflow-hidden rounded-2xl border bg-white transition ${
                      hasExpired
                        ? 'border-rose-200 bg-rose-50/20'
                        : 'border-zinc-200/80'
                    }`}
                  >
                    <div className="border-b border-zinc-200/80 bg-[#F7FAF8]/70 px-4 py-3 sm:px-5">
                      <Link
                        href={`/batches/${encodeURIComponent(kode_batch)}?from=produk`}
                        className="font-mono text-base font-bold text-[#155E3E] underline-offset-4 hover:underline"
                      >
                        {kode_batch}
                      </Link>
                    </div>
                    <div className="divide-y divide-zinc-200/80">
                      {rows.map((row) => {
                        const detailHref = `/batches/${encodeURIComponent(row.kode_batch)}?from=produk${
                          row.hasilKemasanId !== undefined
                            ? `&varian=${row.hasilKemasanId}`
                            : ''
                        }`;
                        return (
                          <div
                            key={row.rowKey}
                            className={`space-y-3 p-4 sm:p-5 ${
                              row.status === 'Expired' ? 'bg-rose-50/30' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <p className="min-w-0 text-base font-semibold text-zinc-900">
                                {row.nama_produk}
                              </p>
                              <StatusBadge status={row.status} />
                            </div>

                            <dl className="grid grid-cols-3 gap-2 border-y border-zinc-200/70 py-2.5">
                              <div>
                                <dt className="text-sm text-zinc-500">Produksi</dt>
                                <dd className="text-lg font-semibold tabular-nums text-zinc-900">
                                  {row.jumlah_diproduksi}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-sm text-zinc-500">Keluar</dt>
                                <dd className="text-lg font-semibold tabular-nums text-zinc-900">
                                  {row.total_keluar}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-sm text-zinc-500">Sisa</dt>
                                <dd className="text-lg font-bold tabular-nums text-zinc-900">
                                  {row.sisa_stok}
                                </dd>
                              </div>
                            </dl>

                            <div className="flex items-center justify-between text-sm text-zinc-600">
                              <span>Tanggal kedaluwarsa {formatTanggalID(row.tanggal_expired)}</span>
                              <span className="font-medium text-zinc-800">
                                {row.sisa_hari === 0
                                  ? 'Kedaluwarsa hari ini'
                                  : row.sisa_hari < 0
                                    ? `Lewat ${Math.abs(row.sisa_hari)} hari`
                                    : `${row.sisa_hari} hari lagi`}
                              </span>
                            </div>

                            <div className="flex flex-wrap gap-2">
                              <Link
                                href={detailHref}
                                className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50/50 px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50"
                              >
                                Detail
                              </Link>
                              {canDispose &&
                                row.status === 'Expired' &&
                                row.sisa_stok > 0 && (
                                  <button
                                    type="button"
                                    disabled={disposingKode === row.rowKey}
                                    onClick={() => void handleMusnahkan(row)}
                                    className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-rose-700 px-4 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:opacity-60"
                                  >
                                    {disposingKode === row.rowKey
                                      ? 'Memproses...'
                                      : 'Musnahkan (Rusak)'}
                                  </button>
                                )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Tabel bersih untuk desktop (kode batch di-merge per grup) */}
            <div className="hidden overflow-hidden rounded-3xl border border-zinc-200/80 bg-white lg:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-base">
                  <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs font-semibold uppercase tracking-wider text-zinc-600">
                    <tr>
                      <th className="px-6 py-4">Kode Batch</th>
                      <th className="px-4 py-4">Varian Produk</th>
                      <th className="px-4 py-4 text-right">Diproduksi</th>
                      <th className="px-4 py-4 text-right">Keluar</th>
                      <th className="px-4 py-4 text-right">Sisa</th>
                      <th className="px-4 py-4">Tanggal Kedaluwarsa</th>
                      <th className="px-4 py-4">Status</th>
                      <th className="px-6 py-4 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleGroups.map(({ kode_batch, rows }, groupIdx) => (
                      <Fragment key={kode_batch}>
                        {rows.map((row, idx) => {
                          const isFirstRow = idx === 0;
                          const detailHref = `/batches/${encodeURIComponent(row.kode_batch)}?from=produk${
                            row.hasilKemasanId !== undefined
                              ? `&varian=${row.hasilKemasanId}`
                              : ''
                          }`;
                          const borderTopClass =
                            groupIdx === 0 && isFirstRow
                              ? ''
                              : isFirstRow
                                ? 'border-t border-zinc-200/80'
                                : 'border-t border-zinc-100';
                          return (
                            <tr
                              key={row.rowKey}
                              className={`transition ${borderTopClass} ${
                                row.status === 'Expired'
                                  ? 'bg-rose-50/35 hover:bg-rose-50/60'
                                  : 'hover:bg-emerald-50/40'
                              }`}
                            >
                              {isFirstRow && (
                                <td
                                  rowSpan={rows.length}
                                  className="border-r border-zinc-100 bg-white px-6 py-4 align-middle font-mono font-semibold text-zinc-900"
                                >
                                  <Link
                                    href={`/batches/${encodeURIComponent(kode_batch)}?from=produk`}
                                    className="text-emerald-800 underline-offset-4 hover:underline"
                                  >
                                    {kode_batch}
                                  </Link>
                                </td>
                              )}
                              <td className="px-4 py-4 text-zinc-700">
                                {row.nama_produk}
                              </td>
                              <td className="px-4 py-4 text-right tabular-nums text-zinc-900">
                                {row.jumlah_diproduksi}
                              </td>
                              <td className="px-4 py-4 text-right tabular-nums text-zinc-600">
                                {row.total_keluar}
                              </td>
                              <td className="px-4 py-4 text-right font-bold tabular-nums text-zinc-900">
                                {row.sisa_stok}
                              </td>
                              <td className="px-4 py-4">
                                <div className="text-zinc-900">
                                  {formatTanggalID(row.tanggal_expired)}
                                </div>
                                <div className="text-sm text-zinc-500">
                                  {row.sisa_hari === 0
                                    ? 'Kedaluwarsa hari ini'
                                    : row.sisa_hari < 0
                                      ? `Lewat ${Math.abs(row.sisa_hari)} hari`
                                      : `${row.sisa_hari} hari lagi`}
                                </div>
                              </td>
                              <td className="px-4 py-4">
                                <StatusBadge status={row.status} />
                              </td>
                              <td className="px-6 py-4 text-center">
                                {canDispose &&
                                row.status === 'Expired' &&
                                row.sisa_stok > 0 ? (
                                  <button
                                    type="button"
                                    disabled={disposingKode === row.rowKey}
                                    onClick={() => void handleMusnahkan(row)}
                                    className="inline-flex min-h-[38px] cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-rose-700 px-4 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:opacity-60"
                                  >
                                    {disposingKode === row.rowKey
                                      ? 'Memproses...'
                                      : 'Musnahkan (Rusak)'}
                                  </button>
                                ) : (
                                  <Link
                                    href={detailHref}
                                    className="inline-flex min-h-[38px] items-center justify-center whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50/50 px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50"
                                  >
                                    Detail
                                  </Link>
                                )}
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
                shownCount={visibleGroups.length}
                totalCount={groupedBatches.length}
                pageSize={PAGE_SIZE}
                itemLabel="batch"
                onShowMore={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                onShowLess={() => setVisibleCount(PAGE_SIZE)}
              />
            </div>

            {groupedBatches.length > PAGE_SIZE && (
              <div className="lg:hidden">
                <ShowMoreControl
                  shownCount={visibleGroups.length}
                  totalCount={groupedBatches.length}
                  pageSize={PAGE_SIZE}
                  itemLabel="batch"
                  bordered={false}
                  onShowMore={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  onShowLess={() => setVisibleCount(PAGE_SIZE)}
                />
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
