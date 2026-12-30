'use client';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { formatDateId, formatNumberId, parseLocaleNumber } from '../rules';
import type {
  BahanMasuk,
  BahanSummaryRow,
  MasterBahan,
  PemakaianBahanBatch,
  PenyesuaianStok,
} from '../types';

interface DetailBahanModalProps {
  loading: boolean;
  loadError: string | null;
  open: boolean;
  material: BahanSummaryRow | null;
  masukList: BahanMasuk[];
  pemakaianList: PemakaianBahanBatch[];
  penyesuaianList: PenyesuaianStok[];
  canManage: boolean;
  canAdjust?: boolean;
  onOpenBuangKedaluwarsa?: (kodeBahan: string) => void;
  onClose: () => void;
  onSaveMaster: (item: MasterBahan, isEdit: boolean) => Promise<string | null>;
  onDeleteMaster: (kodeBahan: string) => Promise<string | null>;
}

type Saring = 'semua' | 'masuk' | 'produksi' | 'hitung';

interface Catatan {
  key: string;
  tipe: Exclude<Saring, 'semua'>;
  judul: string;
  tanggal: string;
  jumlah: number;
  info: [label: string, isi: string | null | undefined][];
}

const SATUAN = ['kg', 'g', 'gram', 'ons', 'butir', 'pcs', 'bungkus', 'sachet', 'ml', 'liter', 'sdt', 'sdm'];

const GAYA = {
  masuk: 'bg-emerald-50 text-[#155E3E]',
  produksi: 'bg-sky-50 text-sky-800',
  hitung: 'bg-amber-50 text-amber-800',
};

export function DetailBahanModal({
  open,
  material,
  masukList,
  pemakaianList,
  penyesuaianList,
  canManage,
  canAdjust,
  onOpenBuangKedaluwarsa,
  onClose,
  onSaveMaster,
  onDeleteMaster,
  loading,
  loadError,
}: DetailBahanModalProps) {
  const [saring, setSaring] = useState<Saring>('semua');
  const [edit, setEdit] = useState(false);
  const [nama, setNama] = useState('');
  const [minimum, setMinimum] = useState('');
  const [satuanBaru, setSatuanBaru] = useState('');
  const [yakinHapus, setYakinHapus] = useState(false);
  const [error, setError] = useState('');
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setSaring('semua');
    setEdit(false);
    setYakinHapus(false);
    setError('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open || !material) return null;
  const { kode_bahan: kode, satuan } = material;
  const expiredQty =
    material.stok_kedaluwarsa !== undefined
      ? material.stok_kedaluwarsa
      : material.sisa > 0 && material.expiry_status === 'kedaluwarsa'
        ? material.sisa
        : 0;
  const layakQty =
    material.stok_layak_pakai ?? Math.max(0, material.sisa - expiredQty);

  const angka = (n: number) => `${formatNumberId(n)} ${satuan}`;
  const tgl = (t?: string | null) => (t ? formatDateId(t) : null);

  const semua: Catatan[] = [
    ...[...material.fefo_lots].sort((a, b) => b.id_masuk - a.id_masuk).map((lot): Catatan => {
      const masuk = masukList.find((m) => m.id === lot.id_masuk);
      return {
        key: `m${lot.id_masuk}`,
        tipe: 'masuk',
        judul: 'Stok Masuk',
        tanggal: lot.tanggal_masuk,
        jumlah: lot.jumlah_awal,
        info: [
          ['Sumber', lot.sumber],
          ['Sisa stok ini', angka(lot.perkiraan_sisa)],
          ['Kedaluwarsa', tgl(lot.tgl_kedaluwarsa) ?? 'Tidak diisi'],
          ['Nomor lot / rak', lot.no_lot],
          ['Tanggal sangrai', tgl(lot.tgl_sangrai)],
          ['Dicatat oleh', masuk?.nama_pencatat],
          ['Catatan', masuk?.catatan],
        ],
      };
    }),
    ...pemakaianList
      .filter((p) => p.kode_material === kode)
      .map((p): Catatan => ({
        key: `p${p.id}`,
        tipe: 'produksi',
        judul: 'Produksi',
        tanggal: p.tanggal_produksi,
        jumlah: -(p.jumlah_terpakai + p.jumlah_rusak),
        info: [
          ['Batch', p.kode_batch],
          ['Produk', p.nama_produk],
          ['Dipakai', angka(p.jumlah_terpakai)],
          ['Rusak', angka(p.jumlah_rusak)],
        ],
      })),
    ...penyesuaianList
      .filter((h) => h.kode_item === kode)
      .map((h): Catatan => ({
        key: `h${h.id}`,
        tipe: 'hitung',
        judul: 'Hitung Ulang',
        tanggal: h.tanggal,
        jumlah: h.selisih,
        info: [
          ['Dicatat oleh', h.nama_pencatat],
          ['Alasan', h.alasan],
        ],
      })),
  ].sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const daftar = semua.filter((c) => saring === 'semua' || c.tipe === saring);

  const tombol = 'inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border px-5 text-sm font-semibold transition';
  const tombolPutih = `${tombol} border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-50`;
  const isian = 'mt-1.5 min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm font-normal text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/35 p-4 sm:items-center"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-zinc-200/80 bg-white shadow-xl">
        <div className="flex items-center justify-between gap-4 border-b border-zinc-200/80 px-6 py-4">
          <h2 className="text-lg font-bold text-zinc-900">Riwayat Bahan</h2>
          <button type="button" onClick={onClose} aria-label="Tutup dialog" className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          {error && (
            <p role="alert" className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
              {error}
            </p>
          )}

          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-base text-zinc-700">
              Sisa <strong className="text-2xl tabular-nums text-zinc-900">{formatNumberId(material.sisa)}</strong> {satuan}
            </p>
            <StatusBadge status={material.status} />
          </div>

          {expiredQty > 0 && (
            <div
              role="alert"
              className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
            >
              <p className="font-bold">
                Ada {formatNumberId(expiredQty)} {satuan} stok kedaluwarsa
              </p>
              <p className="mt-0.5 text-xs text-rose-800">
                Layak pakai: {formatNumberId(layakQty)} {satuan}. Pisahkan agar
                tidak tercampur dengan stok yang masih bagus.
              </p>
              {canAdjust && onOpenBuangKedaluwarsa && (
                <button
                  type="button"
                  onClick={() => onOpenBuangKedaluwarsa(kode)}
                  className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full bg-rose-700 px-4 text-xs font-semibold text-white transition hover:bg-rose-800"
                >
                  Pisahkan / Buang Kedaluwarsa
                </button>
              )}
            </div>
          )}

          {edit ? (
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                const min = parseLocaleNumber(minimum);
                if (!nama.trim() || !(min >= 0)) return setError('Nama dan stok minimum wajib diisi.');
                const gagal = await onSaveMaster(
                  { kode_bahan: kode, nama_bahan: nama.trim(), satuan: satuanBaru, stok_minimum: min },
                  true,
                );
                if (gagal) setError(gagal);
                else onClose();
              }}
            >
              <label className="block text-sm font-semibold text-zinc-900">
                Nama bahan
                <input className={isian} value={nama} onChange={(e) => setNama(e.target.value)} />
              </label>
              <label className="block text-sm font-semibold text-zinc-900">
                Satuan
                <select className={isian} value={satuanBaru} onChange={(e) => setSatuanBaru(e.target.value)}>
                  {Array.from(new Set([satuan, ...SATUAN])).map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </label>
              {satuanBaru !== satuan && (
                <p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  Angka stok tidak ikut dikonversi. Contoh: 5 {satuan} akan terbaca 5 {satuanBaru}.
                </p>
              )}
              <label className="block text-sm font-semibold text-zinc-900">
                Stok minimum ({satuanBaru})
                <input className={isian} inputMode="decimal" value={minimum} onChange={(e) => setMinimum(e.target.value)} />
              </label>
              <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:justify-end">
                <button type="button" className={tombolPutih} onClick={() => setEdit(false)}>Batal</button>
                <button type="submit" className={`${tombol} border-[#155E3E] bg-[#155E3E] text-white hover:bg-[#104A31]`}>Simpan</button>
              </div>
            </form>
          ) : (
            <>
              <dl className="divide-y divide-zinc-200/80 rounded-2xl border border-zinc-200/80 px-4 text-sm sm:text-base">
                {[
                  ['Nama', material.nama_bahan],
                  ['Kode', kode],
                  ['Satuan', satuan],
                  ['Stok minimum', `${formatNumberId(material.stok_minimum)} ${satuan}`],
                ].map(([judul, isi]) => (
                  <div key={judul} className="flex justify-between gap-4 py-2.5">
                    <dt className="text-zinc-500">{judul}</dt>
                    <dd className="text-right font-semibold text-zinc-900">{isi}</dd>
                  </div>
                ))}
              </dl>
              {canManage &&
                (yakinHapus ? (
                  <div role="alert" className="mt-3 rounded-2xl border border-rose-200 bg-rose-50 p-4">
                    <p className="text-sm font-semibold text-rose-800">Yakin mau hapus {material.nama_bahan}?</p>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                      <button type="button" className={tombolPutih} onClick={() => setYakinHapus(false)}>Batal</button>
                      <button
                        type="button"
                        className={`${tombol} border-rose-600 bg-rose-600 text-white hover:bg-rose-700`}
                        onClick={async () => {
                          const gagal = await onDeleteMaster(kode);
                          if (gagal) {
                            setError(gagal);
                            setYakinHapus(false);
                          }
                        }}
                      >
                        Ya, Hapus
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      className={tombolPutih}
                      onClick={() => {
                        setNama(material.nama_bahan);
                        setMinimum(String(material.stok_minimum));
                        setSatuanBaru(satuan);
                        setError('');
                        setEdit(true);
                      }}
                    >
                      Edit
                    </button>
                    <button type="button" className={`${tombol} border-rose-200 bg-white text-rose-700 hover:bg-rose-50`} onClick={() => setYakinHapus(true)}>
                      Hapus
                    </button>
                  </div>
                ))}
            </>
          )}

          <h3 className="mb-2 mt-6 text-base font-bold text-zinc-900">Riwayat Stok</h3>
          <div className="mb-3 flex flex-wrap gap-2">
            {(
              [
                ['semua', 'Semua'],
                ['masuk', 'Stok Masuk'],
                ['produksi', 'Produksi'],
                ['hitung', 'Hitung Ulang'],
              ] as const
            ).map(([key, teks]) => (
              <button
                key={key}
                type="button"
                aria-pressed={saring === key}
                onClick={() => setSaring(key)}
                className={`min-h-[38px] cursor-pointer rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
                  saring === key ? 'border-[#155E3E] bg-[#155E3E] text-white' : 'border-zinc-200 bg-white text-zinc-600 hover:border-emerald-200 hover:text-[#155E3E]'
                }`}
              >
                {teks}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="text-center text-sm text-zinc-500">Memuat riwayat...</p>
          ) : loadError ? (
            <p role="alert" className="text-center text-sm text-rose-800">{loadError}</p>
          ) : daftar.length === 0 ? (
            <p className="text-center text-sm text-zinc-500">Belum ada riwayat.</p>
          ) : (
            <ul className="max-h-[360px] space-y-3 overflow-y-auto rounded-2xl bg-zinc-50 p-3">
              {daftar.map((c) => (
                <li key={c.key} className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${GAYA[c.tipe]}`}>{c.judul}</span>
                    <span className="text-sm text-zinc-500">{formatDateId(c.tanggal)}</span>
                  </div>
                  <p className={`mt-2 text-2xl font-bold tabular-nums ${c.jumlah < 0 ? 'text-rose-600' : 'text-[#155E3E]'}`}>
                    {c.jumlah > 0 ? '+' : ''}
                    {angka(c.jumlah)}
                  </p>
                  <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-zinc-100 pt-3 sm:grid-cols-2">
                    {c.info
                      .filter(([, isi]) => isi)
                      .map(([judul, isi]) => (
                        <div key={judul} className={judul === 'Catatan' || judul === 'Alasan' ? 'sm:col-span-2' : ''}>
                          <dt className="text-xs text-zinc-500">{judul}</dt>
                          <dd className="break-words text-sm font-semibold text-zinc-900">{isi}</dd>
                        </div>
                      ))}
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}