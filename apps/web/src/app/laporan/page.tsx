'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import {
  fetchReport,
  reportDownloadUrl,
  TUJUAN_KELUAR,
  type ReportData,
} from '@/lib/api';

const LAPORAN = [
  { jenis: 'kartu-stok', nama: 'R-A Kartu stok', filter: ['from', 'to', 'item'] },
  {
    jenis: 'rekap-produksi',
    nama: 'R-B Rekap produksi',
    filter: ['from', 'to', 'produk'],
  },
  { jenis: 'stok-expired', nama: 'R-C Stok & expired', filter: ['status'] },
  {
    jenis: 'produk-keluar',
    nama: 'R-D Produk keluar',
    filter: ['from', 'to', 'tujuan'],
  },
  {
    jenis: 'ketertelusuran',
    nama: 'R-E Ketertelusuran batch',
    filter: ['kode_batch'],
  },
] as const;

const LABEL: Record<string, string> = {
  from: 'Dari tanggal',
  to: 'Sampai tanggal',
  item: 'Kode item',
  produk: 'Kode produk',
  status: 'Status',
  tujuan: 'Tujuan',
  kode_batch: 'Kode batch',
};

const field =
  'min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none';

export default function LaporanPage() {
  const [jenis, setJenis] = useState<string>(LAPORAN[0].jenis);
  const [params, setParams] = useState<Record<string, string>>({});
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const aktif = LAPORAN.find((l) => l.jenis === jenis)!;

  useEffect(() => {
    setError(null);
    fetchReport(jenis, params)
      .then(setData)
      .catch((e: Error) => {
        setData(null);
        setError(e.message);
      });
  }, [jenis, params]);

  const set = (k: string, v: string) => setParams((p) => ({ ...p, [k]: v }));

  return (
    <AppShell allowedRoles={['ADMIN', 'PENGURUS', 'PEMBINA']} lebar>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            Laporan
          </h1>
          <p className="mt-1 text-base text-zinc-600">
            Pilih jenis laporan, atur filter, lalu unduh dalam format Excel atau
            PDF.
          </p>
        </div>

        {/* Pilihan Tab Laporan */}
        <div
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
          role="tablist"
          aria-label="Jenis laporan"
        >
          {LAPORAN.map((l) => {
            const active = l.jenis === jenis;
            return (
              <button
                key={l.jenis}
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setJenis(l.jenis);
                  setParams({});
                }}
                className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full px-4 text-base font-semibold whitespace-nowrap transition ${
                  active
                    ? 'bg-[#155E3E] text-white'
                    : 'border border-zinc-200 bg-white text-zinc-700 hover:border-emerald-200 hover:text-emerald-800'
                }`}
              >
                {l.nama}
              </button>
            );
          })}
        </div>

        {/* Filter & Aksi Unduh */}
        <section className="space-y-5 rounded-3xl border border-zinc-200/80 bg-white p-5 sm:p-6">
          <div className="grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-3">
            {aktif.filter.map((f) => (
              <label
                key={f}
                className="block space-y-1.5 text-base font-semibold text-zinc-800"
              >
                <span>{LABEL[f]}</span>
                {f === 'from' || f === 'to' ? (
                  <input
                    className={field}
                    type="date"
                    value={params[f] ?? ''}
                    onChange={(e) => set(f, e.target.value)}
                  />
                ) : f === 'tujuan' ? (
                  <select
                    className={field}
                    value={params[f] ?? ''}
                    onChange={(e) => set(f, e.target.value)}
                  >
                    <option value="">Semua</option>
                    {TUJUAN_KELUAR.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                ) : f === 'status' ? (
                  <select
                    className={field}
                    value={params[f] ?? ''}
                    onChange={(e) => set(f, e.target.value)}
                  >
                    <option value="">Semua</option>
                    {['Aman', 'Mendekati expired', 'Expired', 'Habis'].map(
                      (t) => (
                        <option key={t}>{t}</option>
                      ),
                    )}
                  </select>
                ) : (
                  <input
                    className={field}
                    value={params[f] ?? ''}
                    onChange={(e) => set(f, e.target.value)}
                    placeholder={f === 'kode_batch' ? 'CKJ-261101-01' : ''}
                  />
                )}
              </label>
            ))}
          </div>

          {data && (
            <div className="flex flex-wrap gap-2.5 border-t border-zinc-100 pt-4">
              <a
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#155E3E] px-5 text-base font-semibold text-white transition hover:bg-[#104A31]"
                href={reportDownloadUrl(jenis, params, 'xlsx')}
              >
                Unduh Excel
              </a>
              <a
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-emerald-200 bg-white px-5 text-base font-semibold text-[#155E3E] transition hover:bg-emerald-50"
                href={reportDownloadUrl(jenis, params, 'pdf')}
              >
                Unduh PDF
              </a>
            </div>
          )}
        </section>

        {error && (
          <p
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-base font-medium text-rose-800"
          >
            {error}
          </p>
        )}

        {/* Tabel Hasil Laporan */}
        {data && (
          <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
            <div className="border-b border-zinc-200/80 px-5 py-4 sm:px-6">
              <h2 className="text-lg font-bold text-zinc-900">{data.judul}</h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                  <tr>
                    {data.kolom.map((k) => (
                      <th key={k.key} className="px-3 py-3 font-semibold">
                        {k.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {data.baris.map((b, i) => (
                    <tr
                      key={i}
                      className="transition hover:bg-emerald-50/35"
                    >
                      {data.kolom.map((k) => (
                        <td
                          key={k.key}
                          className={`px-3 py-3 text-zinc-700 ${['nama', 'keterangan', 'material'].includes(k.key) ? '' : 'whitespace-nowrap'}`}
                        >
                          {b[k.key]}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {data.baris.length === 0 && (
                    <tr>
                      <td
                        className="px-6 py-8 text-center text-zinc-500"
                        colSpan={data.kolom.length}
                      >
                        Tidak ada data untuk filter ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
