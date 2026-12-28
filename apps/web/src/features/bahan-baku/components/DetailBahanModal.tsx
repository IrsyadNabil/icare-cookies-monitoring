'use client';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { formatDateId, formatNumberId, parseLocaleNumber } from '../rules';
import type {
  BahanMasuk,
  BahanSummaryRow,
  MasterBahan,
  PemakaianBahanBatch,
  PenyesuaianStok,
} from '../types';

interface DetailBahanModalProps {
  open: boolean;
  material: BahanSummaryRow | null;
  masukList: BahanMasuk[];
  pemakaianList: PemakaianBahanBatch[];
  penyesuaianList: PenyesuaianStok[];
  canManage: boolean;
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

const SATUAN = ['kg', 'g', 'butir', 'pcs', 'ml', 'liter', 'sdt'];

const GAYA = {
  masuk: 'bg-[#E8F5F0] text-[#075B46]',
  produksi: 'bg-[#E8EEF9] text-[#1E429F]',
  hitung: 'bg-[#FEF3C7] text-[#92400E]',
};

export function DetailBahanModal({
  open,
  material,
  masukList,
  pemakaianList,
  penyesuaianList,
  canManage,
  onClose,
  onSaveMaster,
  onDeleteMaster,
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

  const angka = (n: number) => `${formatNumberId(n)} ${satuan}`;
  const tgl = (t?: string | null) => (t ? formatDateId(t) : null);

  const semua: Catatan[] = [
    ...material.fefo_lots.map((lot): Catatan => {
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

  const tombol = 'inline-flex min-h-[44px] items-center justify-center rounded-xl border px-5 text-base font-semibold';
  const tombolPutih = `${tombol} border-[#172B27]/25 bg-white text-[#172B27] hover:bg-[#F5F7F5]`;
  const isian = 'mt-1 w-full rounded-xl border border-[#BCC8C1] bg-[#F5F7F5] px-3 py-2.5 text-base font-normal';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#191C1A]/50 p-4 sm:p-6"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#B8C2BC] px-6 py-4">
          <h2 className="text-[20px] font-bold text-[#191C1A]">Riwayat Bahan</h2>
          <button type="button" onClick={onClose} aria-label="Tutup dialog" className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E6E3] bg-white">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          {error && (
            <p role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-base text-red-700">
              {error}
            </p>
          )}

          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-lg">
              Sisa <strong className="text-2xl tabular-nums">{formatNumberId(material.sisa)}</strong> {satuan}
            </p>
            <span
              className={`rounded-full px-3 py-1 text-sm font-semibold ${
                material.status === 'Habis'
                  ? 'bg-red-600 text-white'
                  : material.status === 'Aman'
                    ? 'bg-[#E8F5F0] text-[#075B46]'
                    : 'bg-[#F5BD28] text-[#172B27]'
              }`}
            >
              {material.status}
            </span>
          </div>

          {edit ? (
            <form
              className="space-y-3"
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
              <label className="block text-base font-semibold">
                Nama bahan
                <input className={isian} value={nama} onChange={(e) => setNama(e.target.value)} />
              </label>
              <label className="block text-base font-semibold">
                Satuan
                <select className={isian} value={satuanBaru} onChange={(e) => setSatuanBaru(e.target.value)}>
                  {Array.from(new Set([satuan, ...SATUAN])).map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </label>
              {satuanBaru !== satuan && (
                <p role="alert" className="rounded-xl bg-[#FEF3C7] px-4 py-3 text-base text-[#92400E]">
                  Angka stok tidak ikut dikonversi. Contoh: 5 {satuan} akan terbaca 5 {satuanBaru}.
                </p>
              )}
              <label className="block text-base font-semibold">
                Stok minimum ({satuanBaru})
                <input className={isian} inputMode="decimal" value={minimum} onChange={(e) => setMinimum(e.target.value)} />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button type="button" className={tombolPutih} onClick={() => setEdit(false)}>Batal</button>
                <button type="submit" className={`${tombol} border-[#075B46] bg-[#075B46] text-white`}>Simpan</button>
              </div>
            </form>
          ) : (
            <>
              <dl className="divide-y divide-[#E2E6E3] rounded-xl border border-[#CBD4CF] px-4 text-base">
                {[
                  ['Nama', material.nama_bahan],
                  ['Kode', kode],
                  ['Satuan', satuan],
                  ['Stok minimum', `${formatNumberId(material.stok_minimum)} ${satuan}`],
                ].map(([judul, isi]) => (
                  <div key={judul} className="flex justify-between gap-4 py-2.5">
                    <dt className="text-[#4F5B54]">{judul}</dt>
                    <dd className="text-right font-semibold">{isi}</dd>
                  </div>
                ))}
              </dl>
              {canManage &&
                (yakinHapus ? (
                  <div role="alert" className="mt-3 rounded-xl border border-red-300 bg-red-50 p-4">
                    <p className="text-base font-semibold text-red-700">Yakin mau hapus {material.nama_bahan}?</p>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <button type="button" className={tombolPutih} onClick={() => setYakinHapus(false)}>Tidak</button>
                      <button
                        type="button"
                        className={`${tombol} border-red-600 bg-red-600 text-white`}
                        onClick={async () => {
                          const gagal = await onDeleteMaster(kode);
                          if (gagal) {
                            setError(gagal);
                            setYakinHapus(false);
                          }
                        }}
                      >
                        Ya, hapus
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      className={`${tombol} border-[#F5BD28] bg-[#FEF3C7] text-[#172B27]`}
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
                    <button type="button" className={`${tombol} border-red-300 bg-red-100 text-red-700`} onClick={() => setYakinHapus(true)}>
                      Hapus
                    </button>
                  </div>
                ))}
            </>
          )}

          <h3 className="mb-2 mt-6 text-base font-bold text-[#191C1A]">Riwayat Stok</h3>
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
                className={`rounded-xl border px-3 py-2 text-base font-medium ${
                  saring === key ? 'border-[#075B46] bg-[#075B46] text-white' : 'border-[#E1E8E4] bg-white text-[#556B65]'
                }`}
              >
                {teks}
              </button>
            ))}
          </div>

          {daftar.length === 0 ? (
            <p className="text-center text-base text-[#4F5B54]">Belum ada riwayat.</p>
          ) : (
            <ul className="max-h-[360px] space-y-3 overflow-y-auto rounded-xl bg-[#F5F7F5] p-3">
              {daftar.map((c) => (
                <li key={c.key} className="rounded-xl border border-[#D5DDD8] bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className={`rounded-full px-3 py-1 text-sm font-bold ${GAYA[c.tipe]}`}>{c.judul}</span>
                    <span className="text-base text-[#4F5B54]">{formatDateId(c.tanggal)}</span>
                  </div>
                  <p className={`mt-2 text-2xl font-bold tabular-nums ${c.jumlah < 0 ? 'text-red-600' : 'text-[#075B46]'}`}>
                    {c.jumlah > 0 ? '+' : ''}
                    {angka(c.jumlah)}
                  </p>
                  <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-[#E2E6E3] pt-3 sm:grid-cols-2">
                    {c.info
                      .filter(([, isi]) => isi)
                      .map(([judul, isi]) => (
                        <div key={judul} className={judul === 'Catatan' || judul === 'Alasan' ? 'sm:col-span-2' : ''}>
                          <dt className="text-sm text-[#66736C]">{judul}</dt>
                          <dd className="break-words text-base font-semibold text-[#172B27]">{isi}</dd>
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