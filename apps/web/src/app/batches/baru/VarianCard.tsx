'use client';

import { gramDariNama, pcsPerKemasan, PCS_PER_RESEP } from '@cookies/shared';
import { addDaysIso, formatTanggalID, type MasterProduk } from '@/lib/batches';
import { hitungMaterial, type StokMaterial } from '@/lib/resep';

export type Stok = StokMaterial & { ukuran?: string };
export interface Varian {
  id: number;
  kodeProduk: string;
  resep: string;
  total: string;
  reject: string;
  kemasan: { kode: string; jumlah: string; label: string | null }[];
}

const kemasanKosong = () => ({ kode: '', jumlah: '', label: null });

export function varianBaru(id: number, kodeProduk = ''): Varian {
  return { id, kodeProduk, resep: '1', total: String(PCS_PER_RESEP), reject: '0', kemasan: [kemasanKosong()] };
}

export function hitungVarian(v: Varian, stok: Stok[], produkOptions: MasterProduk[]) {
  const produk = produkOptions.find((p) => p.kode_produk === v.kodeProduk);
  // Bahan dibaca per 1 resep; perlengkapan dihitung sekali per produksi di halaman
  const template = produk?.template_material;
  const bahan = hitungMaterial(v.kodeProduk, Number(v.resep), 0, stok, template?.filter((t) => t.jenis === 'bahan'));
  const kemasan = v.kemasan.map((row) => {
    const item = stok.find((s) => s.jenis === 'kemasan' && s.kode === row.kode);
    const gram = item ? gramDariNama(item.nama) : null;
    const cocok = stok.find(
      (l) => l.jenis === 'label' && gram !== null && gramDariNama(`${l.nama} ${l.ukuran ?? ''}`) === gram,
    );
    return {
      ...row,
      item,
      label: row.label ?? cocok?.kode ?? '',
      pcs: item ? pcsPerKemasan(item.nama) : null,
      jumlahNum: Number(row.jumlah || 0),
    };
  });
  const bagus = Number(v.total || 0) - Number(v.reject || 0);
  const dikemas = kemasan.reduce((t, r) => t + (r.pcs ?? 0) * r.jumlahNum, 0);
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

const isian = 'mt-1 min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900';

export function VarianCard({
  nomor, varian: v, hasil, produkOptions, terpakai, stok, tanggal, onChange, onHapus,
}: {
  nomor: number;
  varian: Varian;
  hasil: ReturnType<typeof hitungVarian>;
  produkOptions: MasterProduk[];
  terpakai: string[];
  stok: Stok[];
  tanggal: string;
  onChange: (ubahan: Partial<Varian>) => void;
  onHapus?: () => void;
}) {
  const ubahKemasan = (i: number, ubahan: Partial<Varian['kemasan'][number]>) =>
    onChange({ kemasan: v.kemasan.map((r, n) => (n === i ? { ...r, ...ubahan } : r)) });
  const expired = hasil.produk ? addDaysIso(tanggal, hasil.produk.masa_simpan_hari) : '';
  const angka = (judul: string, nilai: string, ubah: (x: string) => void, min: number) => (
    <label className="block text-sm font-medium text-zinc-700">
      {judul}
      <input type="number" min={min} step={1} required value={nilai} onChange={(e) => ubah(e.target.value)} className={isian} />
    </label>
  );

  return (
    <div className="space-y-4 rounded-2xl border border-zinc-200 p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-zinc-900">Varian {nomor}</h3>
        {onHapus && (
          <button type="button" onClick={onHapus} className="min-h-[44px] text-sm font-semibold text-rose-700 hover:underline">
            Hapus varian
          </button>
        )}
      </div>

      <label className="block text-sm font-medium text-zinc-700">
        Varian produk
        <select required value={v.kodeProduk} onChange={(e) => onChange({ kodeProduk: e.target.value })} className={isian}>
          <option value="">Pilih varian</option>
          {produkOptions.map((p) => (
            <option key={p.kode_produk} value={p.kode_produk} disabled={terpakai.includes(p.kode_produk)}>
              {p.kode_produk} — {p.nama_produk}
            </option>
          ))}
        </select>
        {expired && <span className="mt-1 block text-xs text-zinc-500">Kedaluwarsa: {formatTanggalID(`${expired}T00:00:00Z`)}</span>}
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        {angka('Jumlah resep', v.resep, (x) => onChange({ resep: x, total: String(Number(x) * PCS_PER_RESEP || '') }), 1)}
        {angka('Estimasi cookies (pcs)', v.total, (x) => onChange({ total: x }), 1)}
        {angka('Reject (pcs)', v.reject, (x) => onChange({ reject: x }), 0)}
      </div>

      <p className="text-sm font-semibold text-zinc-900">Kemasan</p>
      {hasil.kemasan.map((row, i) => (
        <div key={i} className="grid gap-3 sm:grid-cols-[2fr_1fr_2fr_auto] sm:items-end">
          <label className="block text-sm text-zinc-700">
            Ukuran
            <select value={row.kode} onChange={(e) => ubahKemasan(i, { kode: e.target.value, label: null })} className={isian}>
              <option value="">Pilih kemasan</option>
              {stok.filter((s) => s.jenis === 'kemasan').map((k) => (
                <option key={k.kode} value={k.kode}>{k.nama} (sisa {k.sisa})</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-zinc-700">
            Jumlah
            <input type="number" min={1} step={1} value={row.jumlah} onChange={(e) => ubahKemasan(i, { jumlah: e.target.value })} className={isian} />
          </label>
          <label className="block text-sm text-zinc-700">
            Label
            <select value={row.label} onChange={(e) => ubahKemasan(i, { label: e.target.value })} className={isian}>
              <option value="">Tanpa label</option>
              {stok.filter((s) => s.jenis === 'label').map((l) => (
                <option key={l.kode} value={l.kode}>{l.nama} {l.ukuran} (sisa {l.sisa})</option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => onChange({ kemasan: v.kemasan.filter((_, n) => n !== i) })} className="min-h-[44px] text-sm text-rose-700 hover:underline">
            Hapus
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange({ kemasan: [...v.kemasan, kemasanKosong()] })} className="min-h-[44px] text-sm font-semibold text-[#155E3E]">
        + Tambah kemasan
      </button>

      <p aria-live="polite" className={`rounded-xl px-4 py-3 text-sm ${hasil.sisa < 0 ? 'bg-rose-50 text-rose-900' : 'bg-zinc-50 text-zinc-800'}`}>
        Produk jadi {hasil.bagus} pcs, dikemas {hasil.dikemas} pcs,{' '}
        <strong>{hasil.sisa < 0 ? `kurang ${-hasil.sisa} pcs` : `sisa ${hasil.sisa} pcs`}</strong>
      </p>
    </div>
  );
}
