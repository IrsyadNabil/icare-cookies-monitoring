'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useKonfirmasi } from '@/components/Konfirmasi';
import {
  formatNumberId,
  parseLocaleNumber,
  REFERENCE_DATE,
  validateNonNegativeStock,
} from '../rules';
import type { BahanSummaryRow } from '../types';

interface PenyesuaianStokModalProps {
  open: boolean;
  initialKodeBahan?: string;
  rows: BahanSummaryRow[];
  canAdjust: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    tanggal: string;
    kode_bahan: string;
    selisih: number;
    alasan: string;
  }) => Promise<string | null | void> | string | null | void;
}

export function PenyesuaianStokModal({
  open,
  initialKodeBahan,
  rows,
  canAdjust,
  onClose,
  onSubmit,
}: PenyesuaianStokModalProps) {
  const [tanggal, setTanggal] = useState(REFERENCE_DATE);
  const [kodeBahan, setKodeBahan] = useState(
    initialKodeBahan || rows[0]?.kode_bahan || '',
  );
  const [selisihStr, setSelisihStr] = useState('');
  const [alasan, setAlasan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { konfirmasi, dialogKonfirmasi } = useKonfirmasi();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTanggal(REFERENCE_DATE);
    setKodeBahan(initialKodeBahan || rows[0]?.kode_bahan || '');
    setSelisihStr('');
    setAlasan('');
    setError(null);
  }, [open, initialKodeBahan, rows]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const selectedRow =
    rows.find((r) => r.kode_bahan === kodeBahan) ?? rows[0];
  const currentSisa = selectedRow?.sisa ?? 0;
  const satuan = selectedRow?.satuan ?? 'kg';

  const parsedPreview = parseLocaleNumber(selisihStr);
  const hasPreview = selisihStr.trim() !== '' && Number.isFinite(parsedPreview);
  const previewCheck = hasPreview
    ? validateNonNegativeStock(currentSisa, parsedPreview)
    : null;

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!canAdjust) {
      setError('Hanya peran Pengurus atau Admin yang dapat melakukan penyesuaian stok.');
      return;
    }

    if (!tanggal) {
      setError('Tanggal pencatatan wajib diisi.');
      return;
    }

    const parsedSelisih = parseLocaleNumber(selisihStr);
    if (!Number.isFinite(parsedSelisih) || parsedSelisih === 0) {
      setError('Masukkan nilai selisih (+ atau −) yang valid dan tidak 0.');
      return;
    }

    const roundedSelisih = Math.round(parsedSelisih * 100) / 100;
    const check = validateNonNegativeStock(currentSisa, roundedSelisih);
    if (!check.valid) {
      setError(check.message ?? 'Penyesuaian akan membuat stok menjadi negatif.');
      return;
    }

    if (!alasan.trim()) {
      setError('Alasan penyesuaian wajib diisi (aturan A-05 & R-10).');
      return;
    }

    const setuju = await konfirmasi({
      judul: 'Simpan hasil hitung ulang?',
      rincian: [
        ['Bahan', selectedRow?.nama_bahan ?? kodeBahan],
        ['Selisih', `${roundedSelisih > 0 ? '+' : ''}${formatNumberId(roundedSelisih)} ${satuan}`],
        ['Sisa setelah disimpan', `${formatNumberId(check.nextBalance)} ${satuan}`],
        ['Alasan', alasan.trim()],
      ],
    });
    if (!setuju) return;

    setSubmitting(true);
    try {
      const err = await onSubmit({
        tanggal,
        kode_bahan: kodeBahan,
        selisih: roundedSelisih,
        alasan: alasan.trim(),
      });
      if (typeof err === 'string' && err) {
        setError(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isian =
    'mt-1 w-full rounded-xl border border-[#E1E8E4] bg-[#F5F7F5] px-3 py-2.5 text-base text-[#172B27]';
  const label = 'block text-base font-medium text-[#556B65]';
  const jadiMinus = previewCheck !== null && !previewCheck.valid;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#191C1A]/50 p-4 sm:p-6"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E1E8E4] px-6 py-4">
          <h2 className="text-lg font-bold text-[#172B27]">Hitung Ulang Stok</h2>
          <button type="button" onClick={onClose} aria-label="Tutup dialog" className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E6E3] bg-white">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4 overflow-y-auto p-6">
          {error && (
            <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-base font-medium text-red-700">
              {error}
            </p>
          )}
          <label className={label}>
            Bahan
            <select value={kodeBahan} onChange={(e) => setKodeBahan(e.target.value)} className={isian}>
              {rows.map((r) => (
                <option key={r.kode_bahan} value={r.kode_bahan}>{r.kode_bahan} — {r.nama_bahan}</option>
              ))}
            </select>
          </label>
          <label className={label}>
            Selisih (+/- {satuan})
            <input type="text" required placeholder="-0,5 atau 2" value={selisihStr} onChange={(e) => setSelisihStr(e.target.value)} className={isian} />
          </label>
          {jadiMinus ? (
            <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-base font-medium text-red-700">
              Stok tidak boleh negatif. Sisa sekarang {formatNumberId(currentSisa)} {satuan}.
            </p>
          ) : (
            <p className="text-base text-[#556B65]">
              Sisa sekarang {formatNumberId(currentSisa)} {satuan}
              {previewCheck && `, setelah disimpan ${formatNumberId(previewCheck.nextBalance)} ${satuan}`}.
            </p>
          )}
          <label className={label}>
            Alasan Penyesuaian (Wajib)
            <input type="text" required placeholder="Hasil hitung ulang fisik" value={alasan} onChange={(e) => setAlasan(e.target.value)} className={isian} />
          </label>
          <button type="submit" disabled={!canAdjust || submitting || jadiMinus} className="w-full rounded-xl bg-[#075B46] py-3 text-base font-semibold text-white hover:bg-[#07966D] disabled:opacity-50">
            {submitting ? 'Menyimpan...' : 'Simpan Hitung Ulang'}
          </button>
        </form>
      </div>
      {dialogKonfirmasi}
    </div>
  );
}