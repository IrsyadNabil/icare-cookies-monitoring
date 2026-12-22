'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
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
    initialKodeBahan || rows[0]?.kode_bahan || 'TPG-01',
  );
  const [selisihStr, setSelisihStr] = useState('');
  const [alasan, setAlasan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTanggal(REFERENCE_DATE);
    setKodeBahan(initialKodeBahan || rows[0]?.kode_bahan || 'TPG-01');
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#191C1A]/50 p-4 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-penyesuaian-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl"
      >
        {/* Header Modal */}
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E6E3] px-6 py-5">
          <h2
            id="modal-penyesuaian-title"
            className="jj-headline text-[20px] font-bold leading-[28px] tracking-[-0.2px] text-[#191C1A]"
          >
            Penyesuaian Stok
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E6E3] bg-white text-[#191C1A] transition-colors hover:bg-[#F3F4F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form Modal */}
        <form
          onSubmit={handleFormSubmit}
          className="flex flex-col gap-5 overflow-y-auto p-6"
        >
          {!canAdjust && (
            <div
              role="status"
              className="rounded-[10px] border border-[#B45309]/30 bg-[#FEF3C7] px-4 py-3 text-[13px] text-[#92400E]"
            >
              Peran saat ini tidak memiliki izin opname. Ubah peran ke{' '}
              <strong>Pengurus</strong> atau <strong>Admin</strong> lewat tombol{' '}
              <strong>Lihat Login</strong> untuk menyimpan penyesuaian.
            </div>
          )}

          {/* Tanggal pencatatan */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="adj-tanggal"
              className="text-[13px] font-medium text-[#191C1A]"
            >
              Tanggal pencatatan <span className="text-[#BA1A1A]">*</span>
            </label>
            <input
              id="adj-tanggal"
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              required
              className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] tabular-nums text-[#191C1A] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
            />
          </div>

          {/* Material */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="adj-material"
              className="text-[13px] font-medium text-[#191C1A]"
            >
              Material <span className="text-[#BA1A1A]">*</span>
            </label>
            <select
              id="adj-material"
              value={kodeBahan}
              onChange={(e) => setKodeBahan(e.target.value)}
              className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] text-[#191C1A] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
            >
              {rows.map((r) => (
                <option key={r.kode_bahan} value={r.kode_bahan}>
                  {r.nama_bahan} ({r.satuan}) — sisa {formatNumberId(r.sisa)} {r.satuan}
                </option>
              ))}
            </select>
          </div>

          {/* Selisih (+/−) + Pratinjau Sisa */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="adj-selisih"
                className="text-[13px] font-medium text-[#191C1A]"
              >
                Selisih (+/−) ({satuan}) <span className="text-[#BA1A1A]">*</span>
              </label>
              <input
                id="adj-selisih"
                type="text"
                inputMode="decimal"
                value={selisihStr}
                onChange={(e) => setSelisihStr(e.target.value)}
                placeholder="Contoh: -0,5 atau +1,2"
                required
                className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] tabular-nums text-[#191C1A] placeholder-[#717973] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
              />
            </div>

            <div className="flex flex-col justify-end">
              <div
                className={`rounded-[10px] border px-4 py-2.5 text-[13px] ${
                  previewCheck && !previewCheck.valid
                    ? 'border-[#BA1A1A]/30 bg-[#FFDAD6] text-[#93000A]'
                    : 'border-[#E2E6E3] bg-[#F3F4F0] text-[#4F5B54]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span>Sisa tercatat:</span>
                  <span className="font-semibold tabular-nums text-[#191C1A]">
                    {formatNumberId(currentSisa)} {satuan}
                  </span>
                </div>
                {previewCheck && (
                  <div className="mt-1 flex items-center justify-between gap-2 border-t border-black/10 pt-1">
                    <span>Setelah opname:</span>
                    <span className="font-semibold tabular-nums">
                      {formatNumberId(previewCheck.nextBalance)} {satuan}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Alasan penyesuaian */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="adj-alasan"
              className="text-[13px] font-medium text-[#191C1A]"
            >
              Alasan penyesuaian <span className="text-[#BA1A1A]">*</span>
            </label>
            <textarea
              id="adj-alasan"
              rows={3}
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Catat hasil stok opname atau penyusutan bahan"
              required
              className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] text-[#191C1A] placeholder-[#717973] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[10px] border border-[#BA1A1A]/30 bg-[#FFDAD6] px-4 py-2.5 text-[13px] font-medium text-[#93000A]"
            >
              {error}
            </div>
          )}

          {/* Tombol Aksi Modal */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] border border-[#E2E6E3] bg-white px-5 py-2.5 text-[14px] font-semibold text-[#191C1A] transition-colors hover:bg-[#F3F4F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35] focus-visible:ring-offset-2"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!canAdjust || submitting}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] bg-[#164A35] px-5 py-2.5 text-[14px] font-semibold text-white transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35] focus-visible:ring-offset-2 disabled:opacity-45"
            >
              {submitting ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
