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

    if (alasan.trim().length < 3) {
      setError('Alasan penyesuaian wajib diisi (minimal 3 karakter).');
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
    'mt-1.5 min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base';
  const label = 'block text-sm font-semibold text-zinc-900';
  const jadiMinus = previewCheck !== null && !previewCheck.valid;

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
          <h2 className="text-lg font-bold text-zinc-900">Hitung Ulang Stok</h2>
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
            <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
              Stok tidak boleh negatif. Sisa sekarang {formatNumberId(currentSisa)} {satuan}.
            </p>
          ) : (
            <div className="flex items-center justify-between rounded-2xl bg-zinc-50 px-4 py-3 text-sm">
              <span className="text-zinc-600">
                {previewCheck ? 'Stok setelah diubah' : 'Sisa sekarang'}
              </span>
              <span className="font-bold tabular-nums text-zinc-900">
                {previewCheck
                  ? `${formatNumberId(previewCheck.nextBalance)} ${satuan}`
                  : `${formatNumberId(currentSisa)} ${satuan}`}
              </span>
            </div>
          )}
          <label className={label}>
            Alasan Penyesuaian (Wajib)
            <input type="text" required placeholder="Hasil hitung ulang fisik" value={alasan} onChange={(e) => setAlasan(e.target.value)} className={isian} />
          </label>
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
              disabled={!canAdjust || submitting || jadiMinus}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Hitung Ulang'}
            </button>
          </div>
        </form>
      </div>
      {dialogKonfirmasi}
    </div>
  );
}