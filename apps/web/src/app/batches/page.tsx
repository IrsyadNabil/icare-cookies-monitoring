'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { gramDariNama } from '@cookies/shared';
import { Plus } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { PageTabs } from '@/components/PageTabs';
import { ShowMoreControl } from '@/components/ShowMoreControl';
import { VarianProdukSection } from '@/components/VarianProdukSection';
import { useSessionQuery } from '@/features/auth';
import { type BatchProduksi, fetchBatches, formatTanggalID } from '@/lib/batches';

const PAGE_SIZE = 10;

const TABS = [
  { value: 'varian', label: 'Varian Produk' },
  { value: 'riwayat', label: 'Riwayat Produksi' },
];

function getSortedVariants(batch: BatchProduksi) {
  if (!batch.hasil_kemasan || batch.hasil_kemasan.length === 0) return [];
  return [...batch.hasil_kemasan].sort((a, b) => {
    const ga = gramDariNama(a.nama_produk) ?? Number.POSITIVE_INFINITY;
    const gb = gramDariNama(b.nama_produk) ?? Number.POSITIVE_INFINITY;
    return ga !== gb ? ga - gb : a.id - b.id;
  });
}

function BatchesContent() {
  const router = useRouter();
  const tab = useSearchParams().get('tab') === 'varian' ? 'varian' : 'riwayat';
  const { data: user } = useSessionQuery();
  const canCreateBatch =
    user?.peran === 'ADMIN' ||
    user?.peran === 'OPERATOR' ||
    user?.peran === 'PENGURUS';
  const [batches, setBatches] = useState<BatchProduksi[]>([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBatches();
      // API mengurutkan FEFO; riwayat produksi ditampilkan dari yang terbaru
      setBatches(
        [...data].sort(
          (a, b) =>
            b.tanggal_produksi.localeCompare(a.tanggal_produksi) ||
            b.kode_batch.localeCompare(a.kode_batch),
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengambil data batch dari server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              Batch Produksi
            </h1>
            <p className="mt-1 text-base text-zinc-600">
              Proses produksi dan varian produk. Stok dan kedaluwarsa ada di menu Produk.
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

        <PageTabs
          label="Bagian menu batch produksi"
          tabs={TABS}
          active={tab}
          onChange={(t) =>
            router.replace(t === 'varian' ? '/batches?tab=varian' : '/batches', { scroll: false })
          }
        />

        {tab === 'varian' ? (
          <VarianProdukSection />
        ) : loading ? (
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-10 text-center text-base text-zinc-500">
            Memuat riwayat produksi...
          </div>
        ) : error ? (
          <div role="alert" className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-base text-rose-900">
            <p className="font-semibold">Gagal memuat riwayat produksi</p>
            <p className="mt-1">{error}</p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-full border border-rose-300 bg-white px-5 text-sm font-semibold text-rose-800 hover:bg-rose-100"
            >
              Coba lagi
            </button>
          </div>
        ) : batches.length === 0 ? (
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-10 text-center text-base text-zinc-600">
            Belum ada batch produksi.
          </div>
        ) : (
          <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
            {/* Kartu ringkas untuk HP & tablet (< 1024px) */}
            <ul className="divide-y divide-zinc-200/80 lg:hidden">
              {batches.slice(0, visibleCount).map((batch) => {
                const sortedVariants = getSortedVariants(batch);
                return (
                  <li key={batch.kode_batch} className="space-y-3 p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          href={`/batches/${encodeURIComponent(batch.kode_batch)}`}
                          className="font-mono text-base font-bold text-[#155E3E] underline-offset-4 hover:underline"
                        >
                          {batch.kode_batch}
                        </Link>
                        {sortedVariants.length > 1 ? (
                          <div className="mt-0.5 space-y-0.5 text-sm text-zinc-600">
                            {sortedVariants.map((h) => (
                              <div key={h.id} className="leading-snug">
                                {h.nama_produk}{' '}
                                <span className="tabular-nums text-zinc-500">
                                  ({h.jumlah_kemasan})
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="mt-0.5 text-sm text-zinc-600">
                            {sortedVariants.length === 1
                              ? sortedVariants[0].nama_produk
                              : batch.produk?.nama_produk ?? batch.kode_produk}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-sm text-zinc-500">
                        {formatTanggalID(batch.tanggal_produksi)}
                      </span>
                    </div>
                    <dl className="grid grid-cols-3 gap-2 border-t border-zinc-100 pt-2.5 text-sm">
                      <div className="min-w-0">
                        <dt className="text-zinc-500">Pelaksana</dt>
                        <dd className="truncate font-medium text-zinc-800">{batch.pelaksana}</dd>
                      </div>
                      <div className="text-right">
                        <dt className="text-zinc-500">Berhasil</dt>
                        <dd className="font-semibold tabular-nums text-zinc-900">{batch.jumlah_diproduksi}</dd>
                      </div>
                      <div className="text-right">
                        <dt className="text-zinc-500">Reject</dt>
                        <dd className="font-medium tabular-nums text-zinc-600">{batch.jumlah_reject}</dd>
                      </div>
                    </dl>
                    <div className="pt-1">
                      <Link
                        href={`/batches/${encodeURIComponent(batch.kode_batch)}`}
                        className="inline-flex min-h-[40px] w-full items-center justify-center rounded-full border border-emerald-200 bg-emerald-50/50 px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50"
                      >
                        Detail
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[640px] text-left text-base">
                <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs font-semibold uppercase tracking-wider text-zinc-600">
                  <tr>
                    <th className="px-6 py-4 text-center">Kode Batch</th>
                    <th className="px-4 py-4 text-center">Tanggal Produksi</th>
                    <th className="px-4 py-4 text-center">Varian Produk</th>
                    <th className="px-4 py-4 text-center">Pelaksana</th>
                    <th className="px-4 py-4 text-center">Berhasil</th>
                    <th className="px-4 py-4 text-center">Reject</th>
                    <th className="px-6 py-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/80">
                  {batches.slice(0, visibleCount).map((batch) => {
                    const sortedVariants = getSortedVariants(batch);
                    return (
                      <tr key={batch.kode_batch} className="hover:bg-emerald-50/40">
                        <td className="px-6 py-4 font-mono font-semibold">
                          <Link
                            href={`/batches/${encodeURIComponent(batch.kode_batch)}`}
                            className="inline-flex min-h-[44px] items-center text-emerald-800 underline-offset-4 hover:underline"
                          >
                            {batch.kode_batch}
                          </Link>
                        </td>
                        <td className="px-4 py-4 text-zinc-700">{formatTanggalID(batch.tanggal_produksi)}</td>
                        <td className="px-4 py-4 text-zinc-700">
                          {sortedVariants.length > 1 ? (
                            <div className="space-y-0.5">
                              {sortedVariants.map((h) => (
                                <div key={h.id} className="leading-snug">
                                  {h.nama_produk}{' '}
                                  <span className="text-sm tabular-nums text-zinc-500">
                                    ({h.jumlah_kemasan})
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : sortedVariants.length === 1 ? (
                            sortedVariants[0].nama_produk
                          ) : (
                            batch.produk?.nama_produk ?? batch.kode_produk
                          )}
                        </td>
                        <td className="px-4 py-4 text-zinc-700">{batch.pelaksana}</td>
                        <td className="px-4 py-4 text-right tabular-nums text-zinc-900">{batch.jumlah_diproduksi}</td>
                        <td className="px-4 py-4 text-right tabular-nums text-zinc-600">{batch.jumlah_reject}</td>
                        <td className="px-6 py-4 text-center">
                          <Link
                            href={`/batches/${encodeURIComponent(batch.kode_batch)}`}
                            className="inline-flex min-h-[38px] items-center justify-center whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50/50 px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50"
                          >
                            Detail
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ShowMoreControl
              shownCount={Math.min(visibleCount, batches.length)}
              totalCount={batches.length}
              pageSize={PAGE_SIZE}
              itemLabel="batch"
              onShowMore={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              onShowLess={() => setVisibleCount(PAGE_SIZE)}
            />
          </section>
        )}
      </div>
  );
}

export default function BatchesPage() {
  return (
    <AppShell>
      <Suspense fallback={null}>
        <BatchesContent />
      </Suspense>
    </AppShell>
  );
}
