'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { fetchReport, reportDownloadUrl, TUJUAN_KELUAR, type ReportData } from '@/lib/api';

const LAPORAN = [
  { jenis: 'kartu-stok', nama: 'R-A Kartu stok', filter: ['from', 'to', 'item'] },
  { jenis: 'rekap-produksi', nama: 'R-B Rekap produksi', filter: ['from', 'to', 'produk'] },
  { jenis: 'stok-expired', nama: 'R-C Stok dan expired', filter: ['status'] },
  { jenis: 'produk-keluar', nama: 'R-D Produk keluar', filter: ['from', 'to', 'tujuan'] },
  { jenis: 'ketertelusuran', nama: 'R-E Ketertelusuran batch', filter: ['kode_batch'] },
] as const;
const LABEL: Record<string, string> = { from: 'Dari tanggal', to: 'Sampai tanggal', item: 'Kode item', produk: 'Kode produk', status: 'Status', tujuan: 'Tujuan', kode_batch: 'Kode batch' };
const field = 'h-11 w-full rounded-lg border border-neutral-400 bg-white px-3 text-base';

export default function LaporanPage() {
  const [jenis, setJenis] = useState<string>(LAPORAN[0].jenis);
  const [params, setParams] = useState<Record<string, string>>({});
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const aktif = LAPORAN.find((l) => l.jenis === jenis)!;

  useEffect(() => {
    setError(null);
    fetchReport(jenis, params).then(setData).catch((e: Error) => { setData(null); setError(e.message); });
  }, [jenis, params]);

  const set = (k: string, v: string) => setParams((p) => ({ ...p, [k]: v }));

  return (
    <AppShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Laporan</h1>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Jenis laporan">
          {LAPORAN.map((l) => (
            <button key={l.jenis} role="tab" aria-selected={l.jenis === jenis}
              onClick={() => { setJenis(l.jenis); setParams({}); }}
              className={`h-11 rounded-lg border px-4 text-sm font-semibold ${l.jenis === jenis ? 'bg-black text-white' : 'bg-white'}`}>
              {l.nama}
            </button>
          ))}
        </div>

        <div className="grid max-w-3xl grid-cols-1 gap-3 sm:grid-cols-3">
          {aktif.filter.map((f) => (
            <label key={f} className="block text-sm font-semibold">
              {LABEL[f]}
              {f === 'from' || f === 'to' ? (
                <input className={field} type="date" value={params[f] ?? ''} onChange={(e) => set(f, e.target.value)} />
              ) : f === 'tujuan' ? (
                <select className={field} value={params[f] ?? ''} onChange={(e) => set(f, e.target.value)}>
                  <option value="">Semua</option>{TUJUAN_KELUAR.map((t) => <option key={t}>{t}</option>)}
                </select>
              ) : f === 'status' ? (
                <select className={field} value={params[f] ?? ''} onChange={(e) => set(f, e.target.value)}>
                  <option value="">Semua</option>{['Aman', 'Mendekati expired', 'Expired', 'Habis'].map((t) => <option key={t}>{t}</option>)}
                </select>
              ) : (
                <input className={field} value={params[f] ?? ''} onChange={(e) => set(f, e.target.value)} placeholder={f === 'kode_batch' ? 'CKJ-261101-01' : ''} />
              )}
            </label>
          ))}
        </div>

        {error && <p role="alert" className="text-red-700">{error}</p>}
        {data && (
          <>
            <div className="flex gap-2">
              <a className="inline-flex h-11 items-center rounded-lg bg-black px-4 text-sm font-semibold text-white" href={reportDownloadUrl(jenis, params, 'xlsx')}>Unduh Excel</a>
              <a className="inline-flex h-11 items-center rounded-lg border px-4 text-sm font-semibold" href={reportDownloadUrl(jenis, params, 'pdf')}>Unduh PDF</a>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="mb-2 text-left text-lg font-semibold">{data.judul}</caption>
                <thead><tr className="border-b">{data.kolom.map((k) => <th key={k.key} className="py-2 pr-3">{k.label}</th>)}</tr></thead>
                <tbody>
                  {data.baris.map((b, i) => (
                    <tr key={i} className="border-b">{data.kolom.map((k) => <td key={k.key} className="py-2 pr-3">{b[k.key]}</td>)}</tr>
                  ))}
                  {data.baris.length === 0 && <tr><td className="py-3" colSpan={data.kolom.length}>Tidak ada data.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
