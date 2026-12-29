'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useKonfirmasi } from '@/components/Konfirmasi';
import {
  formatDateId,
  formatNumberId,
  parseLocaleNumber,
  REFERENCE_DATE,
} from '../rules';
import type { BahanSummaryRow } from '../types';

interface BuangKedaluwarsaModalProps {
  open: boolean;
  material: BahanSummaryRow | null;
  canAdjust: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    tanggal: string;
    kode_bahan: string;
    selisih: number;
    alasan: string;
    buang_kedaluwarsa: boolean;
  }) => Promise<string | null | void> | string | null | void;
}

export function BuangKedaluwarsaModal({
  open,
  material,
  canAdjust,
  onClose,
  onSubmit,
}: BuangKedaluwarsaModalProps) {
  const [tanggal, setTanggal] = useState(REFERENCE_DATE);
  const [jumlahStr, setJumlahStr] = useState('');
  const [alasan, setAlasan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { konfirmasi, dialogKonfirmasi } = useKonfirmasi();

  useEffect(() => {
    if (!open || !material) return;
    const defaultJumlah = material.stok_kedaluwarsa ?? 0;
    const expiredDatesLabel =
      material.expired_expiries && material.expired_expiries.length > 0
        ? material.expired_expiries.map((d) => formatDateId(d)).join(', ')
        : material.nearest_expiry
          ? formatDateId(material.nearest_expiry)
          : '';
    const defaultAlasan = expiredDatesLabel
      ? `Pemusnahan bahan kedaluwarsa (tanggal kedaluwarsa ${expiredDatesLabel})`
      : 'Pemusnahan bahan kedaluwarsa';
    setTanggal(REFERENCE_DATE);
    setJumlahStr(defaultJumlah > 0 ? String(defaultJumlah) : '');
    setAlasan(defaultAlasan);
    setError(null);
  }, [open, material]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !material) return null;

  const satuan = material.satuan;
  const stokKedaluwarsa = material.stok_kedaluwarsa ?? 0;
  const stokLayakPakai = material.stok_layak_pakai ?? material.sisa;
  const parsedJumlah = parseLocaleNumber(jumlahStr);
  const validJumlah =
    Number.isFinite(parsedJumlah) &&
    parsedJumlah > 0 &&
    parsedJumlah <= stokKedaluwarsa;
  const roundedJumlah = validJumlah ? Math.round(parsedJumlah * 100) / 100 : 0;
  const sisaSetelah = Math.max(
    0,
    Math.round((material.sisa - roundedJumlah) * 100) / 100,
  );

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!canAdjust) {
      setError(
        'Hanya peran Pengurus atau Admin yang dapat memisahkan/memusnahkan stok kedaluwarsa.',
      );
      return;
    }

    if (!tanggal) {
      setError('Tanggal pencatatan wajib diisi.');
      return;
    }

    if (!Number.isFinite(parsedJumlah) || parsedJumlah <= 0) {
      setError('Jumlah yang dibuang harus lebih dari 0.');
      return;
    }

    if (parsedJumlah > stokKedaluwarsa) {
      setError(
        `Jumlah melebihi stok kedaluwarsa (${formatNumberId(stokKedaluwarsa)} ${satuan}).`,
      );
      return;
    }

    if (alasan.trim().length < 3) {
      setError('Alasan pemusnahan wajib diisi (minimal 3 karakter).');
      return;
    }

    const jumlahFinal = Math.round(parsedJumlah * 100) / 100;
    const setuju = await konfirmasi({
      judul: 'Pisahkan & musnahkan bahan kedaluwarsa?',
      rincian: [
        ['Bahan', `${material.nama_bahan} (${material.kode_bahan})`],
        ['Jumlah dibuang', `${formatNumberId(jumlahFinal)} ${satuan}`],
        ['Tanggal', formatDateId(tanggal)],
        ['Sisa setelah disimpan', `${formatNumberId(sisaSetelah)} ${satuan}`],
        ['Alasan', alasan.trim()],
      ],
      catatan:
        'Catatan ini akan mengurangi stok aktif agar tidak tercampur dengan stok bagus dan otomatis muncul di Laporan Kartu Stok serta Laporan Kedaluwarsa & Pemusnahan.',
    });
    if (!setuju) return;

    setSubmitting(true);
    try {
      const err = await onSubmit({
        tanggal,
        kode_bahan: material.kode_bahan,
        selisih: -jumlahFinal,
        alasan: alasan.trim(),
        buang_kedaluwarsa: true,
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
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-rose-50 text-rose-700">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-zinc-900">
                Pisahkan &amp; Buang Kedaluwarsa
              </h2>
              <p className="text-xs text-zinc-500">
                {material.kode_bahan} — {material.nama_bahan}
              </p>
            </div>
          </div>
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
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-zinc-200/80 bg-zinc-50 p-4 text-sm">
            <div>
              <p className="text-xs font-medium text-rose-700">
                Stok Kedaluwarsa
              </p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-rose-800">
                {formatNumberId(stokKedaluwarsa)} {satuan}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-emerald-700">
                Stok Layak Pakai
              </p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#155E3E]">
                {formatNumberId(stokLayakPakai)} {satuan}
              </p>
            </div>
            {(material.expired_expiries?.length || material.nearest_expiry) && (
              <p className="col-span-2 border-t border-zinc-200/80 pt-2 text-xs text-zinc-600">
                {material.expired_expiries && material.expired_expiries.length > 1
                  ? 'Tanggal kedaluwarsa aktif: '
                  : 'Tanggal kedaluwarsa: '}
                <strong className="font-semibold text-zinc-900">
                  {material.expired_expiries && material.expired_expiries.length > 0
                    ? material.expired_expiries.map((d) => formatDateId(d)).join(', ')
                    : formatDateId(material.nearest_expiry!)}
                </strong>
              </p>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
            >
              {error}
            </p>
          )}

          <label className={label}>
            Tanggal pemusnahan / pemisahan
            <input
              type="date"
              required
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className={isian}
            />
          </label>

          <label className={label}>
            Jumlah dipisahkan / dibuang ({satuan})
            <input
              type="text"
              inputMode="decimal"
              required
              value={jumlahStr}
              onChange={(e) => setJumlahStr(e.target.value)}
              placeholder={String(stokKedaluwarsa)}
              className={isian}
            />
          </label>

          <label className={label}>
            Alasan / Keterangan (Wajib)
            <input
              type="text"
              required
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Pemusnahan bahan kedaluwarsa"
              className={isian}
            />
          </label>

          <p className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
            Pengurangan ini otomatis tercatat di <strong>Laporan Kartu Stok</strong>{' '}
            dan <strong>Laporan Kedaluwarsa &amp; Pemusnahan</strong>.
          </p>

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
              disabled={!canAdjust || submitting || !validJumlah}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-rose-700 px-6 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Buang Kedaluwarsa'}
            </button>
          </div>
        </form>
      </div>
      {dialogKonfirmasi}
    </div>
  );
}