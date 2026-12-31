'use client';

import Link from 'next/link';
import { Suspense, use, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { fetchJejak, formatDateId, type JejakData } from '@/lib/api';

function JejakBatchContent({ kode }: { kode: string }) {
  const from = useSearchParams().get('from');
  const backTarget =
    from === 'produk' ||
    from === 'batches' ||
    from === 'beranda' ||
    from === 'kemasan-label'
      ? {
          href: `/batches/${encodeURIComponent(kode)}${
            from === 'batches' ? '' : `?from=${encodeURIComponent(from)}`
          }`,
          label: '← Kembali ke Detail Batch',
        }
      : {
          href: '/produk?tab=keluar',
          label: '← Kembali ke Produk Keluar',
        };
  const [data, setData] = useState<JejakData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadJejak = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchJejak(kode);
      setData(res);
    } catch (e) {
      setData(null);
      setError(
        e instanceof Error ? e.message : 'Gagal memuat data ketertelusuran batch.',
      );
    } finally {
      setLoading(false);
    }
  }, [kode]);

  useEffect(() => {
    void loadJejak();
  }, [loadJejak]);

  const b = data?.batch;
  return (
    <AppShell allowedRoles={['ADMIN', 'PENGURUS', 'PEMBINA']}>
      <div className="space-y-6">
        <Link href={backTarget.href} className="inline-flex min-h-[40px] items-center text-sm font-medium text-zinc-600 hover:text-zinc-900 hover:underline">{backTarget.label}</Link>
        <h1 className="text-2xl font-bold">Ketertelusuran batch {kode}</h1>
        {loading && (
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-8 text-center text-base text-zinc-500">
            Memuat ketertelusuran batch...
          </div>
        )}
        {error && !loading && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-900"
          >
            <p className="font-semibold">Gagal memuat ketertelusuran batch</p>
            <p className="mt-1 text-sm">{error}</p>
            <button
              type="button"
              onClick={() => void loadJejak()}
              className="mt-3 inline-flex min-h-[40px] items-center rounded-full border border-rose-300 bg-white px-4 text-sm font-semibold text-rose-800 hover:bg-rose-100"
            >
              Coba lagi
            </button>
          </div>
        )}
        {!loading && !error && b && data && (
          <>
            <section className="rounded-3xl border border-zinc-200/80 bg-white p-5 sm:p-6">
              <h2 className="mb-4 text-lg font-bold text-zinc-900">Ringkasan batch</h2>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['Produk', b.produk],
                  ['Pelaksana', b.pelaksana],
                  ['Tanggal produksi', formatDateId(String(b.tanggal_produksi))],
                  ['Tanggal kedaluwarsa', formatDateId(String(b.tanggal_expired))],
                  ['Diproduksi', b.jumlah_diproduksi],
                  ['Reject', b.jumlah_reject],
                  ['Keluar', b.jumlah_keluar],
                  ['Sisa', b.sisa],
                ].map(([k, v]) => (
                  <div key={String(k)} className="rounded-2xl bg-[#F7FAF8] px-4 py-3">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                      {k}
                    </dt>
                    <dd className="mt-1 font-semibold text-zinc-900 tabular-nums">
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            {data.hasil_kemasan && data.hasil_kemasan.length > 0 && (
              <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
                <div className="border-b border-zinc-200/80 px-5 py-4 sm:px-6">
                  <h2 className="text-lg font-bold text-zinc-900">
                    Hasil Kemasan per Varian
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Varian</th>
                        <th className="px-4 py-3 font-semibold">Kode Produk</th>
                        <th className="px-4 py-3 text-right font-semibold">Diproduksi</th>
                        <th className="px-4 py-3 text-right font-semibold">Keluar</th>
                        <th className="px-5 py-3 text-right font-semibold">Sisa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {data.hasil_kemasan.map((h) => (
                        <tr key={h.id} className="transition hover:bg-emerald-50/35">
                          <td className="px-5 py-3 font-semibold text-zinc-900">
                            {h.nama_produk}
                          </td>
                          <td className="px-4 py-3 text-zinc-600">{h.kode_produk}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-zinc-700">
                            {h.jumlah_kemasan}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-zinc-700">
                            {h.jumlah_keluar}
                          </td>
                          <td className="px-5 py-3 text-right font-bold tabular-nums text-zinc-900">
                            {h.sisa_kemasan}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
              <div className="border-b border-zinc-200/80 px-5 py-4 sm:px-6">
                <h2 className="text-lg font-bold text-zinc-900">Material terpakai</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Jenis</th>
                      <th className="px-3 py-3 font-semibold">Kode</th>
                      <th className="px-3 py-3 font-semibold">Nama</th>
                      <th className="px-3 py-3 text-right font-semibold">Terpakai</th>
                      <th className="px-3 py-3 text-right font-semibold">Rusak</th>
                      <th className="px-3 py-3 font-semibold">Lot</th>
                      <th className="px-3 py-3 font-semibold">Sangrai</th>
                      <th className="px-5 py-3 font-semibold">Kedaluwarsa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {data.material.map((m, i) => (
                      <tr key={i} className="transition hover:bg-emerald-50/35">
                        <td className="px-5 py-3 text-zinc-700">{m.jenis}</td>
                        <td className="px-3 py-3 text-zinc-600">{m.kode_material}</td>
                        <td className="px-3 py-3 font-medium text-zinc-900">{m.nama}</td>
                        <td className="px-3 py-3 text-right tabular-nums text-zinc-700">
                          {m.jumlah_terpakai}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-zinc-700">
                          {m.jumlah_rusak}
                        </td>
                        <td className="px-3 py-3 text-zinc-700">{m.lot?.no_lot ?? '-'}</td>
                        <td className="px-3 py-3 whitespace-nowrap text-zinc-700">
                          {formatDateId(m.lot?.tgl_sangrai ?? '-')}
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap text-zinc-700">
                          {formatDateId(m.lot?.tgl_kedaluwarsa ?? '-')}
                        </td>
                      </tr>
                    ))}
                    {data.material.length === 0 && (
                      <tr>
                        <td className="px-5 py-6 text-center text-zinc-500" colSpan={8}>
                          Belum ada catatan pemakaian material.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
              <div className="border-b border-zinc-200/80 px-5 py-4 sm:px-6">
                <h2 className="text-lg font-bold text-zinc-900">Produk keluar</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Tanggal</th>
                      <th className="px-3 py-3 font-semibold">Varian</th>
                      <th className="px-3 py-3 font-semibold">Tujuan</th>
                      <th className="px-3 py-3 text-right font-semibold">Jumlah</th>
                      <th className="px-5 py-3 font-semibold">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {data.keluar.map((k, i) => (
                      <tr key={i} className="transition hover:bg-emerald-50/35">
                        <td className="px-5 py-3 whitespace-nowrap text-zinc-700">
                          {formatDateId(k.tanggal)}
                        </td>
                        <td className="px-3 py-3 text-zinc-800">{k.varian ?? '-'}</td>
                        <td className="px-3 py-3 text-zinc-700">{k.tujuan}</td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-zinc-900">
                          {k.jumlah}
                        </td>
                        <td className="px-5 py-3 text-zinc-600">{k.keterangan ?? '-'}</td>
                      </tr>
                    ))}
                    {data.keluar.length === 0 && (
                      <tr>
                        <td className="px-5 py-6 text-center text-zinc-500" colSpan={5}>
                          Belum ada produk keluar.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}

export default function JejakBatchPage({
  params,
}: {
  params: Promise<{ kode: string }>;
}) {
  const { kode } = use(params);
  return (
    <Suspense fallback={null}>
      <JejakBatchContent kode={kode} />
    </Suspense>
  );
}
