'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { useKonfirmasi } from '@/components/Konfirmasi';
import { ShowMoreControl } from '@/components/ShowMoreControl';
import { StatusBadge } from '@/components/StatusBadge';
import { useSessionQuery } from '@/features/auth';
import { createProdukKeluar } from '@/lib/api';
import { Plus } from 'lucide-react';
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

const PAGE_SIZE = 10;

const STATUS_TABS: { value: StatusTabValue; label: string }[] = [
  { value: 'aktif', label: 'Aktif' },
  { value: 'Aman', label: 'Aman' },
  { value: 'Mendekati expired', label: 'Mendekati kedaluwarsa' },
  { value: 'Expired', label: 'Kedaluwarsa' },
  { value: 'Habis', label: 'Habis' },
];

export default function BatchesPage() {
  const { data: user } = useSessionQuery();
  const canCreateBatch =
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

  const counts = useMemo(() => {
    return batches.reduce(
      (acc, batch) => {
        acc[batch.status] = (acc[batch.status] ?? 0) + 1;
        return acc;
      },
      { Aman: 0, 'Mendekati expired': 0, Expired: 0, Habis: 0 } as Record<
        StatusBatch,
        number
      >,
    );
  }, [batches]);

  const filteredBatches = useMemo(() => {
    return batches.filter((b) => {
      if (statusFilter === 'aktif') {
        if (b.status === 'Habis') return false;
      } else if (b.status !== statusFilter) {
        return false;
      }
      if (produkFilter && b.kode_produk !== produkFilter) return false;
      return true;
    });
  }, [batches, statusFilter, produkFilter]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [statusFilter, produkFilter]);

  const visibleBatches = useMemo(
    () => filteredBatches.slice(0, visibleCount),
    [filteredBatches, visibleCount],
  );

  const totalPerluPerhatian = counts.Expired + counts['Mendekati expired'];

  async function handleMusnahkan(batch: BatchProduksi) {
    if (batch.sisa_stok <= 0) return;
    const tanggal = getTodayJakartaIso();
    const setuju = await konfirmasi({
      judul: `Musnahkan batch kedaluwarsa ${batch.kode_batch}?`,
      rincian: [
        ['Batch', batch.kode_batch],
        ['Varian', batch.produk?.nama_produk ?? batch.kode_produk],
        ['Jumlah keluar', `${batch.sisa_stok} pcs`],
        ['Tujuan', 'rusak (pemusnahan kedaluwarsa)'],
        ['Tanggal', formatTanggalID(`${tanggal}T00:00:00Z`)],
      ],
      catatan:
        'Sisa stok batch akan menjadi 0 pcs (status Habis) dan otomatis tercatat di Laporan Produk Keluar serta Laporan Kedaluwarsa & Pemusnahan.',
    });
    if (!setuju) return;

    setDisposingKode(batch.kode_batch);
    setActionError(null);
    setActionMessage(null);
    try {
      await createProdukKeluar({
        tanggal,
        kode_batch: batch.kode_batch,
        jumlah: batch.sisa_stok,
        tujuan: 'rusak',
        keterangan: `Pemusnahan produk kedaluwarsa (tanggal kedaluwarsa ${formatTanggalID(batch.tanggal_expired)})`,
      });
      setActionMessage(
        `Batch ${batch.kode_batch} (${batch.sisa_stok} pcs) dicatat keluar sebagai produk rusak.`,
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
    <AppShell>
      {dialogKonfirmasi}
      <div className="space-y-6">
        {/* Header halaman langsung ke fungsi utama */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              Batch Produksi
            </h1>
            <p className="mt-1 text-base text-zinc-600">
              Urutan FEFO — tanggal kedaluwarsa terdekat tampil paling atas.
            </p>
          </div>
          {canCreateBatch && (
            <Link
              href="/batches/baru"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-[#155E3E] px-5 text-sm font-semibold text-white transition hover:bg-[#104A31] sm:w-auto sm:text-base"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Catat Produksi
            </Link>
          )}
        </div>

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
              className="min-h-[44px] w-full rounded-full border border-zinc-200 bg-white px-4 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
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
            {/* Kartu ringkas untuk HP (tanpa scroll samping) */}
            <div className="space-y-3 md:hidden">
              {visibleBatches.map((batch) => (
                <article
                  key={batch.kode_batch}
                  className={`rounded-2xl border bg-white p-4 transition sm:p-5 ${
                    batch.status === 'Expired'
                      ? 'border-rose-200 bg-rose-50/30'
                      : 'border-zinc-200/80 hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/batches/${encodeURIComponent(batch.kode_batch)}`}
                        className="font-mono text-base font-bold text-[#155E3E] underline-offset-4 hover:underline"
                      >
                        {batch.kode_batch}
                      </Link>
                      <p className="mt-0.5 text-base text-zinc-600">
                        {batch.produk?.nama_produk ?? batch.kode_produk}
                      </p>
                    </div>
                    <StatusBadge status={batch.status} />
                  </div>

                  <dl className="mt-4 grid grid-cols-3 gap-2 border-y border-zinc-200/80 py-3">
                    <div>
                      <dt className="text-sm text-zinc-500">Produksi</dt>
                      <dd className="text-lg font-semibold tabular-nums text-zinc-900">
                        {batch.jumlah_diproduksi}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-sm text-zinc-500">Keluar</dt>
                      <dd className="text-lg font-semibold tabular-nums text-zinc-900">
                        {batch.total_keluar}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-sm text-zinc-500">Sisa</dt>
                      <dd className="text-lg font-bold tabular-nums text-zinc-900">
                        {batch.sisa_stok}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3 flex items-center justify-between text-sm text-zinc-600">
                    <span>Tanggal kedaluwarsa {formatTanggalID(batch.tanggal_expired)}</span>
                    <span className="font-medium text-zinc-800">
                      {batch.sisa_hari < 0
                        ? `Lewat ${Math.abs(batch.sisa_hari)} hari`
                        : `${batch.sisa_hari} hari lagi`}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      href={`/batches/${encodeURIComponent(batch.kode_batch)}`}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50/50 px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50"
                    >
                      Detail
                    </Link>
                    {canCreateBatch &&
                      batch.status === 'Expired' &&
                      batch.sisa_stok > 0 && (
                        <button
                          type="button"
                          disabled={disposingKode === batch.kode_batch}
                          onClick={() => void handleMusnahkan(batch)}
                          className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-rose-700 px-4 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:opacity-60"
                        >
                          {disposingKode === batch.kode_batch
                            ? 'Memproses...'
                            : 'Musnahkan (Rusak)'}
                        </button>
                      )}
                  </div>
                </article>
              ))}
            </div>

            {/* Tabel bersih untuk desktop */}
            <div className="hidden overflow-hidden rounded-3xl border border-zinc-200/80 bg-white md:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-base">
                  <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-sm text-zinc-600">
                    <tr>
                      <th className="px-6 py-4 font-medium">Kode Batch</th>
                      <th className="px-4 py-4 font-medium">Varian Produk</th>
                      <th className="px-4 py-4 text-right font-medium">
                        Diproduksi
                      </th>
                      <th className="px-4 py-4 text-right font-medium">
                        Keluar
                      </th>
                      <th className="px-4 py-4 text-right font-medium">Sisa</th>
                      <th className="px-4 py-4 font-medium">Tanggal Kedaluwarsa</th>
                      <th className="px-4 py-4 font-medium">Status</th>
                      <th className="px-6 py-4 text-center font-medium">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/80">
                    {visibleBatches.map((batch) => (
                      <tr
                        key={batch.kode_batch}
                        className={`transition ${
                          batch.status === 'Expired'
                            ? 'bg-rose-50/35 hover:bg-rose-50/60'
                            : 'hover:bg-emerald-50/40'
                        }`}
                      >
                        <td className="px-6 py-4 font-mono font-semibold text-zinc-900">
                          <Link
                            href={`/batches/${encodeURIComponent(batch.kode_batch)}`}
                            className="text-emerald-800 underline-offset-4 hover:underline"
                          >
                            {batch.kode_batch}
                          </Link>
                        </td>
                        <td className="px-4 py-4 text-zinc-700">
                          {batch.produk?.nama_produk ?? batch.kode_produk}
                        </td>
                        <td className="px-4 py-4 text-right tabular-nums text-zinc-900">
                          {batch.jumlah_diproduksi}
                        </td>
                        <td className="px-4 py-4 text-right tabular-nums text-zinc-600">
                          {batch.total_keluar}
                        </td>
                        <td className="px-4 py-4 text-right font-bold tabular-nums text-zinc-900">
                          {batch.sisa_stok}
                        </td>
                        <td className="px-4 py-4">
                          <div className="text-zinc-900">
                            {formatTanggalID(batch.tanggal_expired)}
                          </div>
                          <div className="text-sm text-zinc-500">
                            {batch.sisa_hari < 0
                              ? `Lewat ${Math.abs(batch.sisa_hari)} hari`
                              : `${batch.sisa_hari} hari lagi`}
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <StatusBadge status={batch.status} />
                        </td>
                        <td className="px-6 py-4 text-center">
                          {canCreateBatch &&
                          batch.status === 'Expired' &&
                          batch.sisa_stok > 0 ? (
                            <button
                              type="button"
                              disabled={disposingKode === batch.kode_batch}
                              onClick={() => void handleMusnahkan(batch)}
                              className="inline-flex min-h-[38px] cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-rose-700 px-4 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:opacity-60"
                            >
                              {disposingKode === batch.kode_batch
                                ? 'Memproses...'
                                : 'Musnahkan (Rusak)'}
                            </button>
                          ) : (
                            <Link
                              href={`/batches/${encodeURIComponent(batch.kode_batch)}`}
                              className="inline-flex min-h-[38px] items-center justify-center whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50/50 px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50"
                            >
                              Detail
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <ShowMoreControl
              shownCount={visibleBatches.length}
              totalCount={filteredBatches.length}
              pageSize={PAGE_SIZE}
              itemLabel="batch"
              bordered={false}
              onShowMore={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              onShowLess={() => setVisibleCount(PAGE_SIZE)}
            />
          </>
        )}
      </div>
    </AppShell>
  );
}
