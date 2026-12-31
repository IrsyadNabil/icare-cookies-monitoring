'use client';

import {
  formatSuffixUkuran,
  gramDariNama,
  pcsPerKemasan,
  PCS_PER_RESEP,
} from '@cookies/shared';
import { addDaysIso, formatTanggalID, type MasterProduk } from '@/lib/batches';
import { hitungMaterial, type StokMaterial } from '@/lib/resep';

export type Stok = StokMaterial & { ukuran?: string };

export interface KemasanRow {
  kode: string;
  jumlah: string;
  label: string | null;
  kodeProduk: string;
}

export interface Varian {
  id: number;
  kodeProduk: string;
  resep: string;
  total: string;
  reject: string;
  kemasan: KemasanRow[];
}

const kemasanKosong = (): KemasanRow => ({
  kode: '',
  jumlah: '',
  label: null,
  kodeProduk: '',
});

export function varianBaru(id: number, kodeProduk = ''): Varian {
  return {
    id,
    kodeProduk,
    resep: '1',
    total: String(PCS_PER_RESEP),
    reject: '0',
    kemasan: [kemasanKosong()],
  };
}

export function hitungVarian(
  v: Varian,
  stok: Stok[],
  produkOptions: MasterProduk[],
) {
  const produk = produkOptions.find((p) => p.kode_produk === v.kodeProduk);
  // Bahan dibaca per 1 resep; perlengkapan dihitung sekali per produksi di halaman
  const template = produk?.template_material;
  const bahan = hitungMaterial(
    v.kodeProduk,
    Number(v.resep),
    0,
    stok,
    template?.filter((t) => t.jenis === 'bahan'),
  );
  const kemasan = v.kemasan.map((row) => {
    const item = stok.find((s) => s.jenis === 'kemasan' && s.kode === row.kode);
    const gram = item ? gramDariNama(item.nama) : null;
    const cocokLabel = stok.find(
      (l) =>
        l.jenis === 'label' &&
        gram !== null &&
        gramDariNama(`${l.nama} ${l.ukuran ?? ''}`) === gram,
    );
    const autoProduk =
      gram !== null
        ? produkOptions.find((p) => gramDariNama(p.nama_produk) === gram)
        : undefined;
    const effectiveKodeProduk =
      row.kodeProduk || autoProduk?.kode_produk || v.kodeProduk;
    const matchedProduk = produkOptions.find(
      (p) => p.kode_produk === effectiveKodeProduk,
    );
    const pcs = item ? pcsPerKemasan(item.nama) : null;
    const jumlahNum = Number(row.jumlah || 0);
    const totalPcs = (pcs ?? 0) * jumlahNum;
    const suffix = item
      ? formatSuffixUkuran(item.nama)
      : matchedProduk
        ? formatSuffixUkuran(matchedProduk.nama_produk)
        : null;
    return {
      ...row,
      item,
      gram,
      label: row.label ?? cocokLabel?.kode ?? '',
      pcs,
      jumlahNum,
      totalPcs,
      kodeProduk: effectiveKodeProduk,
      matchedProduk,
      suffix,
    };
  });
  const bagus = Number(v.total || 0) - Number(v.reject || 0);
  const dikemas = kemasan.reduce((t, r) => t + r.totalPcs, 0);
  return {
    produk,
    kemasan,
    bagus,
    dikemas,
    sisa: bagus - dikemas,
    bahan: bahan.baris.filter((m) => m.jenis === 'bahan'),
    masalah: bahan.masalah.filter((m) => !/^Stok (kemasan|label) /.test(m)),
    perlengkapan: (template ?? []).filter((t) => t.jenis === 'perlengkapan'),
  };
}

const isian =
  'mt-1 h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3 py-0 text-base leading-normal text-zinc-900 focus:border-emerald-600 focus:outline-none';

export function VarianCard({
  nomor,
  banyakKartu,
  varian: v,
  hasil,
  produkOptions,
  terpakai,
  stok,
  tanggal,
  estimasiKodeBatch,
  onChange,
  onHapus,
}: {
  nomor: number;
  banyakKartu?: number;
  varian: Varian;
  hasil: ReturnType<typeof hitungVarian>;
  produkOptions: MasterProduk[];
  terpakai: string[];
  stok: Stok[];
  tanggal: string;
  estimasiKodeBatch?: string;
  onChange: (ubahan: Partial<Varian>) => void;
  onHapus?: () => void;
}) {
  const ubahKemasan = (i: number, ubahan: Partial<KemasanRow>) =>
    onChange({
      kemasan: v.kemasan.map((r, n) => (n === i ? { ...r, ...ubahan } : r)),
    });
  const expired = hasil.produk
    ? addDaysIso(tanggal, hasil.produk.masa_simpan_hari)
    : '';
  const angka = (
    judul: string,
    nilai: string,
    ubah: (x: string) => void,
    min: number,
  ) => (
    <label className="block text-sm font-medium text-zinc-700">
      {judul}
      <input
        type="number"
        min={min}
        step={1}
        required
        value={nilai}
        onChange={(e) => ubah(e.target.value)}
        className={isian}
      />
    </label>
  );

  const filledRows = hasil.kemasan.filter((r) => r.kode && r.jumlahNum > 0);
  const totalKemasan = filledRows.reduce((sum, r) => sum + r.jumlahNum, 0);
  const previewBatchKode =
    estimasiKodeBatch && /^CKJ-\d{6}-\d{2}$/.test(estimasiKodeBatch)
      ? estimasiKodeBatch
      : estimasiKodeBatch || 'Otomatis';

  return (
    <div className="space-y-4 rounded-2xl border border-zinc-200 p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-zinc-900">
          {(banyakKartu ?? 1) > 1
            ? `Resep & Hasil Pengemasan ${nomor}`
            : 'Resep & Hasil Pengemasan'}
        </h3>
        {onHapus && (
          <button
            type="button"
            onClick={onHapus}
            className="min-h-[44px] cursor-pointer text-sm font-semibold text-rose-700 hover:underline"
          >
            Hapus resep
          </button>
        )}
      </div>

      <label className="block text-sm font-medium text-zinc-700">
        Resep / Varian Acuan
        <select
          required
          value={v.kodeProduk}
          onChange={(e) => onChange({ kodeProduk: e.target.value })}
          className={isian}
        >
          <option value="">Pilih resep acuan</option>
          {produkOptions.map((p) => (
            <option
              key={p.kode_produk}
              value={p.kode_produk}
              disabled={terpakai.includes(p.kode_produk)}
            >
              {p.kode_produk} — {p.nama_produk}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-xs text-zinc-500">
          Dipakai sebagai acuan takaran bahan baku per 1 resep (mis. Cookies
          jagung 250 g). Hasil kemasan di bawah bebas dibagi ke beberapa ukuran.
          {expired
            ? ` · Estimasi kedaluwarsa: ${formatTanggalID(`${expired}T00:00:00Z`)}`
            : ''}
        </span>
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        {angka(
          'Jumlah resep',
          v.resep,
          (x) =>
            onChange({
              resep: x,
              total: String(Number(x) * PCS_PER_RESEP || ''),
            }),
          1,
        )}
        {angka('Estimasi cookies (pcs)', v.total, (x) => onChange({ total: x }), 1)}
        {angka('Reject (pcs)', v.reject, (x) => onChange({ reject: x }), 0)}
      </div>

      <div className="space-y-3 border-t border-zinc-100 pt-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-zinc-900">
              Pembagian Kemasan &amp; Varian Produk Jadi
            </p>
            <p className="text-xs text-zinc-500">
              Tiap ukuran kemasan otomatis jadi stok terpisah di menu Produk
              Jadi dengan satuan kemasan.
            </p>
          </div>
        </div>

        {hasil.kemasan.map((row, i) => (
          <div
            key={i}
            className="space-y-2.5 rounded-xl border border-zinc-200/80 bg-[#F7FAF8]/70 p-3"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm text-zinc-700">
                Ukuran kemasan
                <select
                  value={row.kode}
                  onChange={(e) => {
                    const nextKode = e.target.value;
                    const kItem = stok.find(
                      (s) => s.jenis === 'kemasan' && s.kode === nextKode,
                    );
                    const g = kItem ? gramDariNama(kItem.nama) : null;
                    const matched =
                      g !== null
                        ? produkOptions.find(
                            (p) => gramDariNama(p.nama_produk) === g,
                          )
                        : undefined;
                    ubahKemasan(i, {
                      kode: nextKode,
                      label: null,
                      kodeProduk: matched?.kode_produk ?? v.kodeProduk,
                    });
                  }}
                  className={isian}
                >
                  <option value="">Pilih kemasan</option>
                  {stok
                    .filter((s) => s.jenis === 'kemasan')
                    .map((k) => (
                      <option key={k.kode} value={k.kode}>
                        {k.nama} (sisa {k.sisa})
                      </option>
                    ))}
                </select>
              </label>

              <label className="block text-sm text-zinc-700">
                Jumlah (kemasan)
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={row.jumlah}
                  onChange={(e) => ubahKemasan(i, { jumlah: e.target.value })}
                  placeholder="Mis. 3"
                  className={isian}
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <label className="block text-sm text-zinc-700">
                Varian produk jadi
                <select
                  value={row.kodeProduk}
                  onChange={(e) =>
                    ubahKemasan(i, { kodeProduk: e.target.value })
                  }
                  className={isian}
                >
                  <option value="">Pilih varian produk</option>
                  {produkOptions.map((p) => (
                    <option key={p.kode_produk} value={p.kode_produk}>
                      {p.kode_produk} — {p.nama_produk}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm text-zinc-700">
                Label
                <select
                  value={row.label}
                  onChange={(e) => ubahKemasan(i, { label: e.target.value })}
                  className={isian}
                >
                  <option value="">Tanpa label</option>
                  {stok
                    .filter((s) => s.jenis === 'label')
                    .map((l) => (
                      <option key={l.kode} value={l.kode}>
                        {l.nama} {l.ukuran} (sisa {l.sisa})
                      </option>
                    ))}
                </select>
              </label>

              {v.kemasan.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      kemasan: v.kemasan.filter((_, n) => n !== i),
                    })
                  }
                  className="inline-flex h-[44px] cursor-pointer items-center justify-center rounded-xl border border-rose-200 bg-white px-3.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
                >
                  Hapus
                </button>
              )}
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={() => onChange({ kemasan: [...v.kemasan, kemasanKosong()] })}
          className="inline-flex min-h-[42px] cursor-pointer items-center rounded-full border border-emerald-200 bg-white px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50"
        >
          + Tambah ukuran kemasan
        </button>
      </div>

      <p
        aria-live="polite"
        className={`rounded-xl px-4 py-3 text-sm ${
          hasil.sisa < 0
            ? 'bg-rose-50 text-rose-900'
            : 'bg-zinc-50 text-zinc-800'
        }`}
      >
        Cookies siap kemas <strong>{hasil.bagus} pcs</strong> · Dikemas{' '}
        <strong>{hasil.dikemas} pcs</strong> ·{' '}
        <strong>
          {hasil.sisa < 0
            ? `kurang ${-hasil.sisa} pcs`
            : `sisa belum dikemas ${hasil.sisa} pcs`}
        </strong>
      </p>

      {filledRows.length > 0 && (
        <div className="space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#155E3E]">
              Pratinjau Batch &amp; Varian Kemasan
            </p>
            <span className="font-mono text-xs font-bold text-[#155E3E] sm:text-sm">
              {previewBatchKode} · {totalKemasan} kemasan
            </span>
          </div>
          <ul className="space-y-1.5 border-t border-emerald-200/60 pt-2 text-sm text-zinc-800">
            {filledRows.map((row, idx) => (
              <li
                key={`${row.kode}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <span className="min-w-0 font-medium text-zinc-800">
                  {row.matchedProduk?.nama_produk ?? row.kodeProduk}
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-zinc-900">
                  {row.jumlahNum} kemasan{' '}
                  <span className="font-normal text-zinc-500">
                    ({row.totalPcs} pcs)
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
