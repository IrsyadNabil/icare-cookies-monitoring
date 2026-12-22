'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import {
  TUJUAN_KELUAR,
  createProdukKeluar,
  fetchBatchSisa,
  fetchProdukKeluar,
  formatDateId,
  type BatchSisaRow,
  type ProdukKeluarRow,
} from '@/lib/api';

const field = 'h-11 w-full rounded-lg border border-neutral-400 bg-white px-3 text-base';

export default function ProdukKeluarPage() {
  const [batches, setBatches] = useState<BatchSisaRow[]>([]);
  const [riwayat, setRiwayat] = useState<ProdukKeluarRow[]>([]);
  const [kode, setKode] = useState('');
  const [jumlah, setJumlah] = useState('');
  const [tujuan, setTujuan] = useState<string>('penjualan');
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [keterangan, setKeterangan] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [b, r] = await Promise.all([fetchBatchSisa(), fetchProdukKeluar()]);
    setBatches(b);
    setRiwayat(r);
    setKode((cur) => cur || b.find((x) => x.sisa > 0 && x.status !== 'Expired')?.kode_batch || '');
  }, []);

  useEffect(() => {
    load().catch((e: Error) => setError(e.message));
  }, [load]);

  const terpilih = batches.find((b) => b.kode_batch === kode);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);
    try {
      await createProdukKeluar({ tanggal, kode_batch: kode, jumlah: Number(jumlah), tujuan, keterangan });
      setOk('Produk keluar tersimpan.');
      setJumlah('');
      setKeterangan('');
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <AppShell>
      <div className="space-y-8">
        <h1 className="text-2xl font-bold">Produk keluar</h1>

        <form onSubmit={submit} className="max-w-xl space-y-4">
          <label className="block text-sm font-semibold">
            Batch (expired terdekat di atas)
            <select className={field} value={kode} onChange={(e) => setKode(e.target.value)} required>
              <option value="" disabled>Pilih batch</option>
              {batches.filter((b) => b.sisa > 0).map((b) => (
                <option key={b.kode_batch} value={b.kode_batch}>
                  {b.kode_batch} · sisa {b.sisa} pcs · exp {b.tanggal_expired}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-semibold">
              Jumlah (pcs)
              <input className={field} type="number" min={1} max={terpilih?.sisa} value={jumlah} onChange={(e) => setJumlah(e.target.value)} required />
            </label>
            <label className="block text-sm font-semibold">
              Tujuan
              <select className={field} value={tujuan} onChange={(e) => setTujuan(e.target.value)}>
                {TUJUAN_KELUAR.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-sm font-semibold">
            Tanggal
            <input className={field} type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} required />
          </label>
          <label className="block text-sm font-semibold">
            Keterangan (opsional)
            <input className={field} value={keterangan} onChange={(e) => setKeterangan(e.target.value)} />
          </label>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          {ok && <p role="status" className="text-green-800">{ok}</p>}
          <button type="submit" className="h-12 w-full rounded-lg bg-black text-base font-semibold text-white">Simpan produk keluar</button>
        </form>

        <section>
          <h2 className="mb-2 text-lg font-semibold">Stok produk per batch</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead><tr className="border-b"><th className="py-2">Batch</th><th>Diproduksi</th><th>Keluar</th><th>Sisa</th><th>Expired</th><th>Status</th><th /></tr></thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.kode_batch} className="border-b">
                    <td className="py-2 font-medium">{b.kode_batch}</td><td>{b.jumlah_diproduksi}</td><td>{b.jumlah_keluar}</td><td>{b.sisa}</td>
                    <td>{formatDateId(b.tanggal_expired)}</td><td><StatusBadge status={b.status} /></td>
                    <td><Link className="underline" href={`/batch/${b.kode_batch}`}>Telusuri</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-semibold">Riwayat produk keluar</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead><tr className="border-b"><th className="py-2">Tanggal</th><th>Batch</th><th>Jumlah</th><th>Tujuan</th><th>Keterangan</th></tr></thead>
              <tbody>
                {riwayat.map((r) => (
                  <tr key={r.id} className="border-b"><td className="py-2">{formatDateId(r.tanggal)}</td><td>{r.kode_batch}</td><td>{r.jumlah}</td><td>{r.tujuan}</td><td>{r.keterangan ?? ''}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
