'use client';

import Link from 'next/link';
import { use, useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { fetchJejak, formatDateId, type JejakData } from '@/lib/api';

export default function JejakBatchPage({ params }: { params: Promise<{ kode: string }> }) {
  const { kode } = use(params);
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
        <Link href="/produk-keluar" className="text-sm underline">← Kembali</Link>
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
            <dl className="grid max-w-xl grid-cols-2 gap-x-4 gap-y-1 text-sm">
              {[['Produk', b.produk], ['Pelaksana', b.pelaksana], ['Tanggal produksi', formatDateId(String(b.tanggal_produksi))], ['Tanggal kedaluwarsa', formatDateId(String(b.tanggal_expired))],
                ['Diproduksi', b.jumlah_diproduksi], ['Reject', b.jumlah_reject], ['Keluar', b.jumlah_keluar], ['Sisa', b.sisa]].map(([k, v]) => (
                <div key={String(k)} className="contents"><dt className="font-semibold">{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            <section>
              <h2 className="mb-2 text-lg font-semibold">Material terpakai</h2>
              <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
                <thead><tr className="border-b"><th className="py-2">Jenis</th><th>Kode</th><th>Nama</th><th>Terpakai</th><th>Rusak</th><th>Lot</th><th>Sangrai</th><th>Kedaluwarsa</th></tr></thead>
                <tbody>
                  {data.material.map((m, i) => <tr key={i} className="border-b"><td className="py-2">{m.jenis}</td><td>{m.kode_material}</td><td>{m.nama}</td><td>{m.jumlah_terpakai}</td><td>{m.jumlah_rusak}</td><td>{m.lot?.no_lot ?? '-'}</td><td>{formatDateId(m.lot?.tgl_sangrai ?? '-')}</td><td>{formatDateId(m.lot?.tgl_kedaluwarsa ?? '-')}</td></tr>)}
                  {data.material.length === 0 && <tr><td className="py-3" colSpan={8}>Belum ada catatan pemakaian material.</td></tr>}
                </tbody>
              </table></div>
            </section>
            <section>
              <h2 className="mb-2 text-lg font-semibold">Produk keluar</h2>
              <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm">
                <thead><tr className="border-b"><th className="py-2">Tanggal</th><th>Tujuan</th><th>Jumlah</th><th>Keterangan</th></tr></thead>
                <tbody>
                  {data.keluar.map((k, i) => <tr key={i} className="border-b"><td className="py-2">{formatDateId(k.tanggal)}</td><td>{k.tujuan}</td><td>{k.jumlah}</td><td>{k.keterangan ?? ''}</td></tr>)}
                  {data.keluar.length === 0 && <tr><td className="py-3" colSpan={4}>Belum ada produk keluar.</td></tr>}
                </tbody>
              </table></div>
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
