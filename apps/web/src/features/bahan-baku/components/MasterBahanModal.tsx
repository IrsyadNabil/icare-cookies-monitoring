'use client';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useKonfirmasi } from '@/components/Konfirmasi';
import { parseLocaleNumber } from '../rules';
import type { MasterBahan } from '../types';

interface MasterBahanModalProps {
  open: boolean;
  masterBahan: MasterBahan[];
  onClose: () => void;
  onSaveBaru: (item: MasterBahan, jumlahAwal: number, kedaluwarsa: string) => Promise<string | null>;
}

const SATUAN = ['kg', 'g', 'butir', 'pcs', 'ml', 'liter', 'sdt'];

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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const jumlahAwal = jumlah.trim() ? parseLocaleNumber(jumlah) : 0;
    const stokMinimum = parseLocaleNumber(minimum);
    if (!nama.trim()) return setError('Nama bahan wajib diisi.');
    if (!(jumlahAwal >= 0)) return setError('Jumlah sekarang harus angka 0 atau lebih.');
    if (!(stokMinimum >= 0)) return setError('Stok minimum harus angka 0 atau lebih.');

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
      ],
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
    'mt-1 w-full rounded-xl border border-[#E1E8E4] bg-[#F5F7F5] px-3 py-2.5 text-base text-[#172B27]';
  const label = 'block text-base font-medium text-[#556B65]';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#191C1A]/50 p-4 sm:p-6"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E1E8E4] px-6 py-4">
          <h2 className="text-lg font-bold text-[#172B27]">Tambah Bahan Baru</h2>
          <button type="button" onClick={onClose} aria-label="Tutup dialog" className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E6E3] bg-white">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-6">
          {error && (
            <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-base font-medium text-red-700">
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
              Tanggal kedaluwarsa (boleh kosong)
              <input type="date" value={kedaluwarsa} onChange={(e) => setKedaluwarsa(e.target.value)} className={isian} />
            </label>
          )}
          <label className={label}>
            Stok minimum ({satuan})
            <input type="text" inputMode="decimal" value={minimum} onChange={(e) => setMinimum(e.target.value)} className={isian} />
          </label>
          <button type="submit" disabled={proses} className="w-full rounded-xl bg-[#07966D] py-3 text-base font-semibold text-white hover:bg-[#075B46] disabled:opacity-50">
            {proses ? 'Menyimpan...' : 'Simpan Bahan'}
          </button>
        </form>
      </div>
      {dialogKonfirmasi}
    </div>
  );
}