'use client';

import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { fetchJejak, formatDateId, type JejakData } from '@/lib/api';

export default function JejakBatchPage({ params }: { params: Promise<{ kode: string }> }) {
  const { kode } = use(params);
  const [data, setData] = useState<JejakData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchJejak(kode).then(setData).catch((e: Error) => setError(e.message));
  }, [kode]);

  const b = data?.batch;
  return (
    <AppShell>
      <div className="space-y-6">
        <Link href="/produk-keluar" className="text-sm underline">← Kembali</Link>
        <h1 className="text-2xl font-bold">Ketertelusuran batch {kode}</h1>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        {b && data && (
          <>
            <dl className="grid max-w-xl grid-cols-2 gap-x-4 gap-y-1 text-sm">
              {[['Produk', b.produk], ['Pelaksana', b.pelaksana], ['Tanggal produksi', formatDateId(String(b.tanggal_produksi))], ['Expired', formatDateId(String(b.tanggal_expired))],
                ['Diproduksi', b.jumlah_diproduksi], ['Reject', b.jumlah_reject], ['Keluar', b.jumlah_keluar], ['Sisa', b.sisa]].map(([k, v]) => (
                <div key={String(k)} className="contents"><dt className="font-semibold">{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            <section>
              <h2 className="mb-2 text-lg font-semibold">Material terpakai</h2>
              <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
                <thead><tr className="border-b"><th className="py-2">Jenis</th><th>Kode</th><th>Nama</th><th>Terpakai</th><th>Rusak</th><th>Lot</th><th>Sangrai</th><th>Kedaluwarsa</th></tr></thead>
                <tbody>{data.material.map((m, i) => <tr key={i} className="border-b"><td className="py-2">{m.jenis}</td><td>{m.kode_material}</td><td>{m.nama}</td><td>{m.jumlah_terpakai}</td><td>{m.jumlah_rusak}</td><td>{m.lot?.no_lot ?? '-'}</td><td>{formatDateId(m.lot?.tgl_sangrai ?? '-')}</td><td>{formatDateId(m.lot?.tgl_kedaluwarsa ?? '-')}</td></tr>)}</tbody>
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
