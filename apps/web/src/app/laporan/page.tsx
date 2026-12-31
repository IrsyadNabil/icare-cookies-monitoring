'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ShowMoreControl } from '@/components/ShowMoreControl';
import { StatusBadge } from '@/components/StatusBadge';
import {
  fetchReport,
  formatDateId,
  reportDownloadUrl,
  TUJUAN_KELUAR,
  type ReportData,
} from '@/lib/api';
import {
  fetchBatches,
  fetchProducts,
  type BatchProduksi,
  type MasterProduk,
} from '@/lib/batches';

const LAPORAN = [
  { jenis: 'kartu-stok', nama: 'Kartu stok', filter: ['from', 'to', 'kategori', 'item'] },
  {
    jenis: 'rekap-produksi',
    nama: 'Rekap produksi',
    filter: ['from', 'to', 'produk'],
  },
  { jenis: 'stok-expired', nama: 'Stok & kedaluwarsa', filter: ['produk', 'status'] },
  {
    jenis: 'kedaluwarsa-pemusnahan',
    nama: 'Kedaluwarsa & pemusnahan',
    filter: ['from', 'to'],
  },
  {
    jenis: 'produk-keluar',
    nama: 'Produk keluar',
    filter: ['from', 'to', 'tujuan'],
  },
  {
    jenis: 'ketertelusuran',
    nama: 'Ketertelusuran batch',
    filter: ['kode_batch'],
  },
] as const;

const LABEL: Record<string, string> = {
  from: 'Dari tanggal',
  to: 'Sampai tanggal',
  kategori: 'Jenis',
  item: 'Item',
  produk: 'Varian produk',
  status: 'Status',
  tujuan: 'Tujuan',
  kode_batch: 'Kode batch',
};

const KATEGORI = ['bahan', 'kemasan', 'label', 'perlengkapan'];
const KOLOM_ITEM = ['jenis', 'kode', 'nama', 'satuan']; // jadi judul kelompok di kartu stok
const KOLOM_ANGKA = ['masuk', 'terpakai', 'rusak', 'penyesuaian', 'sisa', 'diproduksi', 'reject', 'keluar', 'sisa_hari', 'transaksi', 'jumlah'];
const KOLOM_NOL_KOSONG = ['masuk', 'terpakai', 'rusak', 'penyesuaian'];

type Baris = ReportData['baris'][number];

const istilah = (t: string) =>
  t
    .replace(/\(expired\s+/gi, '(tanggal kedaluwarsa ')
    .replace(/Mendekati expired/g, 'Mendekati kedaluwarsa')
    .replace(/mendekati expired/g, 'mendekati kedaluwarsa')
    .replace(/\bExpired\b/g, 'Kedaluwarsa')
    .replace(/\bexpired\b/g, 'kedaluwarsa')
    .replace(/\bExp\b/g, 'Tanggal kedaluwarsa');

function isi(key: string, v: string | number) {
  if (key === 'tanggal' || key === 'expired') return v ? formatDateId(String(v)) : '–';
  if (KOLOM_NOL_KOSONG.includes(key) && v === 0) return '–';
  if (key === 'status' || key === 'keterangan') return istilah(String(v));
  return v;
}

const TABLE_PAGE_SIZE = 15;
const GROUP_PAGE_SIZE = 5;

function Tabel({ kolom, baris, sejajar }: { kolom: ReportData['kolom']; baris: Baris[]; sejajar?: boolean }) {
  const [visibleCount, setVisibleCount] = useState(TABLE_PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(TABLE_PAGE_SIZE);
  }, [baris]);

  const visibleRows = baris.slice(0, visibleCount);
  const rata = (key: string) => (KOLOM_ANGKA.includes(key) ? 'text-right tabular-nums' : 'text-left');
  return (
    <>
      <div className="overflow-x-auto">
        <table className={`w-full text-sm ${sejajar ? 'min-w-[760px] table-fixed' : 'min-w-[640px]'}`}>
          <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              {kolom.map((k) => (
                <th key={k.key} className={`px-3 py-3 font-semibold ${rata(k.key)}`}>
                  {istilah(k.label)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {visibleRows.map((b, i) => (
              <tr key={i} className="transition hover:bg-emerald-50/35">
                {kolom.map((k) => (
                  <td
                    key={k.key}
                    className={`px-3 py-3 ${rata(k.key)} ${k.key === 'sisa' ? 'font-bold text-zinc-900' : 'text-zinc-700'} ${['nama', 'produk', 'varian', 'keterangan', 'material'].includes(k.key) ? '' : 'whitespace-nowrap'}`}
                  >
                    {isi(k.key, b[k.key])}
                  </td>
                ))}
              </tr>
            ))}
            {baris.length === 0 && (
              <tr>
                <td className="px-6 py-8 text-center text-zinc-500" colSpan={kolom.length}>
                  Tidak ada data untuk filter ini.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <ShowMoreControl
        shownCount={visibleRows.length}
        totalCount={baris.length}
        pageSize={TABLE_PAGE_SIZE}
        itemLabel="baris"
        onShowMore={() => setVisibleCount((prev) => prev + TABLE_PAGE_SIZE)}
        onShowLess={() => setVisibleCount(TABLE_PAGE_SIZE)}
      />
    </>
  );
}

const field =
  'h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 py-0 text-sm leading-normal text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base';

function BatchCombobox({
  id,
  value,
  batches,
  onChange,
}: {
  id: string;
  value: string;
  batches: BatchProduksi[];
  onChange: (nextValue: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
        setIsFiltering(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const filteredBatches = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!isFiltering || !q) return batches;
    return batches.filter((b) => {
      const namaProduk = b.produk?.nama_produk?.toLowerCase() ?? '';
      const hasilCocok = (b.hasil_kemasan ?? []).some(
        (h) =>
          h.nama_produk.toLowerCase().includes(q) ||
          h.kode_produk.toLowerCase().includes(q),
      );
      return (
        b.kode_batch.toLowerCase().includes(q) ||
        namaProduk.includes(q) ||
        b.kode_produk.toLowerCase().includes(q) ||
        hasilCocok
      );
    });
  }, [batches, value, isFiltering]);

  const selectBatch = (kode: string) => {
    onChange(kode);
    setOpen(false);
    setIsFiltering(false);
    setActiveIndex(-1);
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-listbox`}
          aria-autocomplete="list"
          value={value}
          placeholder="Ketik atau pilih kode batch..."
          onFocus={() => {
            setOpen(true);
            setActiveIndex(-1);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setIsFiltering(true);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              setIsFiltering(false);
              return;
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!open) {
                setOpen(true);
                setActiveIndex(0);
              } else {
                setActiveIndex((prev) =>
                  Math.min(prev + 1, filteredBatches.length - 1),
                );
              }
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((prev) => Math.max(prev - 1, -1));
              return;
            }
            if (e.key === 'Enter' && open && activeIndex >= 0) {
              e.preventDefault();
              const chosen = filteredBatches[activeIndex];
              if (chosen) selectBatch(chosen.kode_batch);
            }
          }}
          className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white pl-4 pr-20 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#155E3E] focus:outline-none sm:text-base"
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setIsFiltering(false);
                setOpen(true);
                inputRef.current?.focus();
              }}
              aria-label="Hapus kode batch"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOpen((prev) => {
                const next = !prev;
                if (next) {
                  setIsFiltering(false);
                  inputRef.current?.focus();
                }
                return next;
              });
            }}
            aria-label={open ? 'Tutup daftar batch' : 'Buka daftar batch'}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {open && (
        <div
          id={`${id}-listbox`}
          role="listbox"
          aria-label="Daftar kode batch"
          className="absolute left-0 right-0 z-30 mt-2 max-h-72 overflow-y-auto rounded-2xl border border-zinc-200/80 bg-white p-1.5 shadow-xl"
        >
          {filteredBatches.length === 0 ? (
            <p className="px-3 py-4 text-center text-sm text-zinc-500">
              {batches.length === 0
                ? 'Belum ada data batch.'
                : `Tidak ada batch yang cocok dengan "${value}".`}
            </p>
          ) : (
            <div className="space-y-0.5">
              {filteredBatches.map((b, idx) => {
                const selected =
                  b.kode_batch.toLowerCase() === value.trim().toLowerCase();
                const highlighted = idx === activeIndex;
                return (
                  <button
                    key={b.kode_batch}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectBatch(b.kode_batch)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                      selected
                        ? 'bg-emerald-50 text-[#155E3E]'
                        : highlighted
                          ? 'bg-zinc-100 text-zinc-900'
                          : 'text-zinc-900 hover:bg-zinc-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">
                        {b.kode_batch}
                      </p>
                      <p className="truncate text-xs text-zinc-500">
                        {b.hasil_kemasan && b.hasil_kemasan.length > 1
                          ? b.hasil_kemasan
                              .map((h) => `${h.nama_produk} (${h.jumlah_kemasan})`)
                              .join(', ')
                          : (b.produk?.nama_produk ?? b.kode_produk)}{' '}
                        · {formatDateId(b.tanggal_produksi)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <StatusBadge status={b.status} />
                      {selected && (
                        <Check
                          className="h-4 w-4 text-[#155E3E]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function LaporanPage() {
  const [jenis, setJenis] = useState<string>(LAPORAN[0].jenis);
  const [params, setParams] = useState<Record<string, string>>({});
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [items, setItems] = useState<Baris[]>([]);
  const [batches, setBatches] = useState<BatchProduksi[]>([]);
  const [products, setProducts] = useState<MasterProduk[]>([]);
  const [groupVisible, setGroupVisible] = useState(GROUP_PAGE_SIZE);
  const [itemsError, setItemsError] = useState<string | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<'xlsx' | 'pdf' | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const aktif = LAPORAN.find((l) => l.jenis === jenis)!;

  // Pilihan dropdown item diambil dari kartu stok tanpa filter (satu baris per item).
  useEffect(() => {
    const controller = new AbortController();
    setItemsError(null);
    fetchReport('kartu-stok', {}, controller.signal)
      .then((r) =>
        setItems([
          ...new Map(r.baris.map((b) => [`${b.jenis}|${b.kode}`, b])).values(),
        ]),
      )
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setItems([]);
        setItemsError(
          err instanceof Error ? err.message : 'Gagal memuat daftar item.',
        );
      });
    return () => controller.abort();
  }, [retryCount]);

  // Pilihan dropdown kode batch dan varian produk
  useEffect(() => {
    let active = true;
    fetchBatches()
      .then((rows) => {
        if (active) setBatches(rows);
      })
      .catch(() => {
        if (active) setBatches([]);
      });
    fetchProducts()
      .then((rows) => {
        if (active) setProducts(rows);
      })
      .catch(() => {
        if (active) setProducts([]);
      });
    return () => {
      active = false;
    };
  }, [retryCount]);

  const kelompok = new Map<string, Baris[]>();
  if (data?.jenis === 'kartu-stok') {
    for (const b of data.baris) {
      const key = `${b.jenis}|${b.kode}`;
      kelompok.set(key, [...(kelompok.get(key) ?? []), b]);
    }
  }

  const ketertelusuranKosong =
    jenis === 'ketertelusuran' && !(params.kode_batch ?? '').trim();

  useEffect(() => {
    if (jenis === 'ketertelusuran' && !(params.kode_batch ?? '').trim()) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const kodeInput = (params.kode_batch ?? '').trim();
    const exactMatch =
      jenis === 'ketertelusuran' &&
      batches.some((b) => b.kode_batch.toLowerCase() === kodeInput.toLowerCase());
    const delayMs = jenis === 'ketertelusuran' && !exactMatch ? 350 : 0;

    setDownloadError(null);
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      setGroupVisible(GROUP_PAGE_SIZE);
      fetchReport(jenis, params, controller.signal)
        .then((res) => {
          setData(res);
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setData(null);
          setError(
            err instanceof Error ? err.message : 'Gagal memuat data laporan.',
          );
          setLoading(false);
        });
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [jenis, params, retryCount, batches]);

  async function handleDownload(format: 'xlsx' | 'pdf') {
    setDownloadingFormat(format);
    setDownloadError(null);
    try {
      const res = await fetch(reportDownloadUrl(jenis, params, format), {
        credentials: 'include',
      });
      if (res.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!res.ok) {
        let message = `Gagal mengunduh laporan (${format.toUpperCase()}).`;
        try {
          const body = (await res.json()) as { message?: string | string[] };
          if (typeof body.message === 'string') message = body.message;
          else if (Array.isArray(body.message) && body.message[0]) {
            message = body.message[0];
          }
        } catch {
          // ignore non-JSON body
        }
        setDownloadError(message);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `laporan-${jenis}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setDownloadError('Tidak dapat terhubung ke server untuk mengunduh laporan.');
    } finally {
      setDownloadingFormat(null);
    }
  }

  const set = (k: string, v: string) => setParams((p) => ({ ...p, [k]: v }));

  return (
    <AppShell allowedRoles={['ADMIN', 'PENGURUS', 'PEMBINA']}>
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
          <div className="grid max-w-5xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {aktif.filter.map((f) =>
              f === 'kode_batch' ? (
                <div key={f} className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="filter-kode-batch"
                    className="block text-sm font-semibold text-zinc-800 sm:text-base"
                  >
                    {LABEL[f]}
                  </label>
                  <BatchCombobox
                    id="filter-kode-batch"
                    value={params[f] ?? ''}
                    batches={batches}
                    onChange={(nextValue) => set(f, nextValue)}
                  />
                </div>
              ) : (
                <label
                  key={f}
                  className="block space-y-1.5 text-sm font-semibold text-zinc-800 sm:text-base"
                >
                  <span>{LABEL[f]}</span>
                  {f === 'from' || f === 'to' ? (
                    <input
                      className={field}
                      type="date"
                      value={params[f] ?? ''}
                      onChange={(e) => set(f, e.target.value)}
                    />
                  ) : f === 'kategori' ? (
                    <select
                      className={field}
                      value={params[f] ?? ''}
                      onChange={(e) =>
                        setParams((p) => ({
                          ...p,
                          kategori: e.target.value,
                          item: '',
                        }))
                      }
                    >
                      <option value="">Semua</option>
                      {KATEGORI.map((t) => (
                        <option key={t} value={t}>
                          {t[0].toUpperCase() + t.slice(1)}
                        </option>
                      ))}
                    </select>
                  ) : f === 'item' ? (
                    <select
                      className={field}
                      value={params[f] ?? ''}
                      onChange={(e) => set(f, e.target.value)}
                    >
                      <option value="">Semua</option>
                      {items
                        .filter(
                          (i) =>
                            !params.kategori || i.jenis === params.kategori,
                        )
                        .map((i) => (
                          <option key={`${i.jenis}|${i.kode}`} value={i.kode}>
                            {i.nama} ({i.kode})
                          </option>
                        ))}
                    </select>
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
                  ) : f === 'produk' ? (
                    <select
                      className={field}
                      value={params[f] ?? ''}
                      onChange={(e) => set(f, e.target.value)}
                    >
                      <option value="">Semua varian</option>
                      {products.map((p) => (
                        <option key={p.kode_produk} value={p.kode_produk}>
                          {p.nama_produk} ({p.kode_produk})
                        </option>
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
                          <option key={t} value={t}>
                            {istilah(t)}
                          </option>
                        ),
                      )}
                    </select>
                  ) : (
                    <input
                      className={field}
                      value={params[f] ?? ''}
                      onChange={(e) => set(f, e.target.value)}
                    />
                  )}
                </label>
              ),
            )}
          </div>

          {itemsError && (
            <p className="text-sm text-rose-700">
              Daftar pilihan item gagal dimuat: {itemsError}
            </p>
          )}

          {data && !loading && (
            <div className="space-y-2.5 border-t border-zinc-100 pt-4">
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={downloadingFormat !== null}
                  onClick={() => void handleDownload('xlsx')}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-5 text-base font-semibold text-white transition hover:bg-[#104A31] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {downloadingFormat === 'xlsx' ? 'Mengunduh...' : 'Unduh Excel'}
                </button>
                <button
                  type="button"
                  disabled={downloadingFormat !== null}
                  onClick={() => void handleDownload('pdf')}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-emerald-200 bg-white px-5 text-base font-semibold text-[#155E3E] transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {downloadingFormat === 'pdf' ? 'Mengunduh...' : 'Unduh PDF'}
                </button>
              </div>
              {downloadError && (
                <p role="alert" className="text-sm font-medium text-rose-700">
                  {downloadError}
                </p>
              )}
            </div>
          )}
        </section>

        {loading && (
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-10 text-center text-base text-zinc-500">
            Memuat laporan...
          </div>
        )}

        {ketertelusuranKosong ? (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-base text-rose-800"
          >
            Kode batch wajib diisi
          </div>
        ) : (
          error &&
          !loading && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-base text-rose-800"
            >
              <p className="font-semibold">Gagal memuat laporan</p>
              <p className="mt-1">{error}</p>
              <button
                type="button"
                onClick={() => setRetryCount((c) => c + 1)}
                className="mt-3 inline-flex min-h-[44px] items-center rounded-full border border-rose-300 bg-white px-5 text-sm font-semibold text-rose-800 hover:bg-rose-100"
              >
                Coba lagi
              </button>
            </div>
          )
        )}

        {/* Tabel Hasil Laporan */}
        {data && !loading && !error && (
          <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
            <div className="border-b border-zinc-200/80 px-5 py-4 sm:px-6">
              <h2 className="text-lg font-bold text-zinc-900">{istilah(data.judul)}</h2>
            </div>

            {kelompok.size > 0 ? (
              <>
                {[...kelompok].slice(0, groupVisible).map(([key, rows]) => (
                  <div key={key} className="border-b border-zinc-200/80 last:border-b-0">
                    <h3 className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-3 text-base">
                      <span className="font-bold text-zinc-900">
                        {rows[0].nama}{' '}
                        <span className="font-normal text-zinc-500">
                          {rows[0].kode} · {rows[0].jenis}
                        </span>
                      </span>
                      <span className="text-zinc-700">
                        Sisa{params.to ? ' akhir periode' : ''}{' '}
                        <strong className="text-zinc-900">
                          {rows[rows.length - 1].sisa} {rows[0].satuan}
                        </strong>
                      </span>
                    </h3>
                    <Tabel kolom={data.kolom.filter((k) => !KOLOM_ITEM.includes(k.key))} baris={rows} sejajar />
                  </div>
                ))}
                <ShowMoreControl
                  shownCount={Math.min(groupVisible, kelompok.size)}
                  totalCount={kelompok.size}
                  pageSize={GROUP_PAGE_SIZE}
                  itemLabel="item"
                  onShowMore={() => setGroupVisible((prev) => prev + GROUP_PAGE_SIZE)}
                  onShowLess={() => setGroupVisible(GROUP_PAGE_SIZE)}
                />
              </>
            ) : (
              <Tabel kolom={data.kolom} baris={data.baris} />
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
