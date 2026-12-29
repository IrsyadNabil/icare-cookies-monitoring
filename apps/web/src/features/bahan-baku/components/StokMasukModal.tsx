'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useKonfirmasi } from '@/components/Konfirmasi';
import { formatDateId, parseLocaleNumber, REFERENCE_DATE } from '../rules';
import type { MasterBahan } from '../types';

interface StokMasukModalProps {
  open: boolean;
  initialKodeBahan?: string;
  masterBahan: MasterBahan[];
  onClose: () => void;
  onSubmit: (payload: {
    tanggal: string;
    kode_bahan: string;
    jumlah: number;
    sumber: string;
    no_lot?: string;
    tgl_kedaluwarsa?: string;
    tgl_sangrai?: string;
    catatan?: string;
  }) => Promise<string | null | void> | string | null | void;
}

export function StokMasukModal({
  open,
  initialKodeBahan,
  masterBahan,
  onClose,
  onSubmit,
}: StokMasukModalProps) {
  const [tanggal, setTanggal] = useState(REFERENCE_DATE);
  const [kodeBahan, setKodeBahan] = useState(
    initialKodeBahan || masterBahan[0]?.kode_bahan || '',
  );
  const [jumlahStr, setJumlahStr] = useState('');
  const [sumber, setSumber] = useState('');
  const [noLot, setNoLot] = useState('');
  const [tglKedaluwarsa, setTglKedaluwarsa] = useState('');
  const [tglSangrai, setTglSangrai] = useState('');
  const [catatan, setCatatan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { konfirmasi, dialogKonfirmasi } = useKonfirmasi();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTanggal(REFERENCE_DATE);
    setKodeBahan(initialKodeBahan || masterBahan[0]?.kode_bahan || '');
    setJumlahStr('');
    setSumber('');
    setNoLot('');
    setTglKedaluwarsa('');
    setTglSangrai('');
    setCatatan('');
    setError(null);
  }, [open, initialKodeBahan, masterBahan]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const selectedMaster =
    masterBahan.find((m) => m.kode_bahan === kodeBahan) ?? masterBahan[0];
  const satuan = selectedMaster?.satuan ?? 'kg';
  const sudahKedaluwarsa =
    tglKedaluwarsa !== '' && tglKedaluwarsa <= REFERENCE_DATE;
  const isTepung =
    kodeBahan === 'BHN-01' ||
    Boolean(selectedMaster?.nama_bahan.toLowerCase().includes('tepung'));
  const opsiSumber = isTepung
    ? ['Hasil penepungan KWT', 'Pembelian']
    : ['Pembelian', 'Pemasok mitra'];

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!tanggal) {
      setError('Tanggal pencatatan wajib diisi.');
      return;
    }

    const parsedJumlah = parseLocaleNumber(jumlahStr);
    if (!Number.isFinite(parsedJumlah) || parsedJumlah <= 0) {
      setError('Jumlah stok masuk harus lebih dari 0.');
      return;
    }

    if (!opsiSumber.includes(sumber)) {
      setError('Pilih sumber bahan.');
      return;
    }

    if (!tglKedaluwarsa) {
      setError('Tanggal kedaluwarsa wajib diisi.');
      return;
    }

    const jumlah = Math.round(parsedJumlah * 100) / 100;
    const setuju = await konfirmasi({
      judul: 'Simpan stok masuk?',
      rincian: [
        ['Bahan', selectedMaster?.nama_bahan ?? kodeBahan],
        ['Tanggal', tanggal],
        ['Jumlah masuk', `${jumlah.toLocaleString('id-ID')} ${satuan}`],
        ['Sumber', sumber],
        ['Kedaluwarsa', formatDateId(tglKedaluwarsa)],
      ],
      catatan: sudahKedaluwarsa
        ? 'Tanggal ini sudah kedaluwarsa, jadi stoknya tidak bisa dipakai untuk produksi. Cek lagi tanggalnya.'
        : undefined,
    });
    if (!setuju) return;

    setSubmitting(true);
    try {
      const err = await onSubmit({
        tanggal,
        kode_bahan: kodeBahan,
        jumlah,
        sumber: sumber.trim(),
        no_lot: noLot.trim() || undefined,
        tgl_kedaluwarsa: tglKedaluwarsa || undefined,
        tgl_sangrai: tglSangrai || undefined,
        catatan: catatan.trim() || undefined,
      });
      if (typeof err === 'string' && err) {
        setError(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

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
          <h2 className="text-lg font-bold text-zinc-900">Catat Stok Masuk</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4 overflow-y-auto p-6">
          {error && (
            <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
              {error}
            </p>
          )}
          <div className="rounded-2xl bg-zinc-50 px-4 py-3 text-base font-bold text-zinc-900">
            {selectedMaster?.nama_bahan}
          </div>
          <label className={label}>
            Tanggal
            <input type="date" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} className={isian} />
          </label>
          <label className={label}>
            Jumlah Masuk ({satuan})
            <input type="text" inputMode="decimal" required placeholder="0" value={jumlahStr} onChange={(e) => setJumlahStr(e.target.value)} className={isian} />
          </label>
          <label className={label}>
            Sumber
            <select required value={opsiSumber.includes(sumber) ? sumber : ''} onChange={(e) => setSumber(e.target.value)} className={isian}>
              <option value="" disabled>Pilih sumber</option>
              {opsiSumber.map((opsi) => (
                <option key={opsi} value={opsi}>{opsi}</option>
              ))}
            </select>
          </label>
          <label className={label}>
            Tanggal Kedaluwarsa (wajib)
            <input type="date" required value={tglKedaluwarsa} onChange={(e) => setTglKedaluwarsa(e.target.value)} className={isian} />
          </label>
          {sudahKedaluwarsa && (
            <p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Tanggal ini sudah kedaluwarsa. Cek lagi sebelum menyimpan.
            </p>
          )}
          <label className={label}>
            Catatan
            <input type="text" placeholder="Keterangan" value={catatan} onChange={(e) => setCatatan(e.target.value)} className={isian} />
          </label>
          <details>
            <summary className="cursor-pointer py-2 text-sm font-semibold text-[#155E3E]">Isian tambahan (boleh kosong)</summary>
            <div className="mt-2 space-y-4">
              <label className={label}>
                Nomor Lot / Rak
                <input type="text" value={noLot} onChange={(e) => setNoLot(e.target.value)} className={isian} />
              </label>
              <label className={label}>
                Tanggal Sangrai / Penepungan
                <input type="date" value={tglSangrai} onChange={(e) => setTglSangrai(e.target.value)} className={isian} />
              </label>
            </div>
          </details>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Stok Masuk'}
            </button>
          </div>
        </form>
      </div>
      {dialogKonfirmasi}
    </div>
  );
}