'use client';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useKonfirmasi } from '@/components/Konfirmasi';
import { formatDateId, parseLocaleNumber, REFERENCE_DATE } from '../rules';
import type { MasterBahan } from '../types';

interface MasterBahanModalProps {
  open: boolean;
  masterBahan: MasterBahan[];
  onClose: () => void;
  onSaveBaru: (item: MasterBahan, jumlahAwal: number, kedaluwarsa: string) => Promise<string | null>;
}

const SATUAN = ['kg', 'g', 'gram', 'ons', 'butir', 'pcs', 'bungkus', 'sachet', 'ml', 'liter', 'sdt', 'sdm'];

export function MasterBahanModal({ open, masterBahan, onClose, onSaveBaru }: MasterBahanModalProps) {
  const [nama, setNama] = useState('');
  const [satuan, setSatuan] = useState('kg');
  const [jumlah, setJumlah] = useState('');
  const [kedaluwarsa, setKedaluwarsa] = useState('');
  const [minimum, setMinimum] = useState('1');
  const [error, setError] = useState('');
  const [proses, setProses] = useState(false);
  const { konfirmasi, dialogKonfirmasi } = useKonfirmasi();

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setNama('');
    setSatuan('kg');
    setJumlah('');
    setKedaluwarsa('');
    setMinimum('1');
    setError('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open) return null;

  // Tanggal hanya dipakai kalau ada jumlah awal
  const adaStokAwal = jumlah.trim() !== '' && parseLocaleNumber(jumlah) > 0;
  const sudahKedaluwarsa =
    adaStokAwal && kedaluwarsa !== '' && kedaluwarsa <= REFERENCE_DATE;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const jumlahAwal = jumlah.trim() ? parseLocaleNumber(jumlah) : 0;
    const stokMinimum = parseLocaleNumber(minimum);
    if (!nama.trim()) return setError('Nama bahan wajib diisi.');
    if (!(jumlahAwal >= 0)) return setError('Jumlah sekarang harus angka 0 atau lebih.');
    if (!(stokMinimum >= 0)) return setError('Stok minimum harus angka 0 atau lebih.');

    if (jumlahAwal > 0 && !kedaluwarsa) return setError('Tanggal kedaluwarsa wajib diisi.');

    // Kode otomatis: BHN-01, BHN-02, ...
    const nomor = masterBahan
      .filter((m) => m.kode_bahan.startsWith('BHN-'))
      .map((m) => Number(m.kode_bahan.slice(4)) || 0);
    const kode = `BHN-${String(Math.max(0, ...nomor) + 1).padStart(2, '0')}`;

    const setuju = await konfirmasi({
      judul: 'Simpan bahan baru?',
      rincian: [
        ['Nama', nama.trim()],
        ['Jumlah sekarang', `${jumlahAwal.toLocaleString('id-ID')} ${satuan}`],
        ['Stok minimum', `${stokMinimum.toLocaleString('id-ID')} ${satuan}`],
        ...(jumlahAwal > 0
          ? [['Kedaluwarsa', formatDateId(kedaluwarsa)] as [string, string]]
          : []),
      ],
      catatan: sudahKedaluwarsa
        ? 'Tanggal ini sudah kedaluwarsa, jadi stoknya tidak bisa dipakai untuk produksi. Cek lagi tanggalnya.'
        : undefined,
    });
    if (!setuju) return;

    setProses(true);
    const gagal = await onSaveBaru(
      { kode_bahan: kode, nama_bahan: nama.trim(), satuan, stok_minimum: stokMinimum },
      jumlahAwal,
      kedaluwarsa,
    );
    setProses(false);
    if (gagal) setError(gagal);
  }

  const isian =
    'mt-1.5 min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base';
  const label = 'block text-sm font-semibold text-zinc-900';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/35 p-4 sm:items-center"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-zinc-200/80 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 px-6 py-4">
          <h2 className="text-lg font-bold text-zinc-900">Tambah Bahan Baru</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-6">
          {error && (
            <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
              {error}
            </p>
          )}
          <label className={label}>
            Nama Bahan
            <input type="text" placeholder="Susu bubuk" value={nama} onChange={(e) => setNama(e.target.value)} className={isian} />
          </label>
          <label className={label}>
            Satuan
            <select value={satuan} onChange={(e) => setSatuan(e.target.value)} className={isian}>
              {SATUAN.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className={label}>
            Jumlah sekarang (boleh kosong)
            <input type="text" inputMode="decimal" value={jumlah} onChange={(e) => setJumlah(e.target.value)} className={isian} />
          </label>
          {jumlah.trim() !== '' && (
            <label className={label}>
              Tanggal kedaluwarsa (wajib)
              <input type="date" value={kedaluwarsa} onChange={(e) => setKedaluwarsa(e.target.value)} className={isian} />
            </label>
          )}
          {sudahKedaluwarsa && (
            <p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Tanggal ini sudah kedaluwarsa. Cek lagi sebelum menyimpan.
            </p>
          )}
          <label className={label}>
            Stok minimum ({satuan})
            <input type="text" inputMode="decimal" value={minimum} onChange={(e) => setMinimum(e.target.value)} className={isian} />
          </label>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={proses}
              onClick={onClose}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={proses}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31] disabled:opacity-50"
            >
              {proses ? 'Menyimpan...' : 'Simpan Bahan'}
            </button>
          </div>
        </form>
      </div>
      {dialogKonfirmasi}
    </div>
  );
}