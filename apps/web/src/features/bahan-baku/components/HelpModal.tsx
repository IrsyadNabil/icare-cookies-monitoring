'use client';

import { useEffect } from 'react';
import { HelpCircle, X } from 'lucide-react';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

export function HelpModal({ open, onClose }: HelpModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-help-title"
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-zinc-200/80 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-zinc-200/80 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="h-5 w-5 text-[#155E3E]" aria-hidden="true" />
            <h2
              id="modal-help-title"
              className="text-lg font-bold text-zinc-900"
            >
              Panduan Singkat Bahan Baku
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-6 text-sm leading-relaxed text-zinc-900">
          <div>
            <h3 className="font-semibold text-[#155E3E]">1. Perhitungan Sisa Stok (R-01)</h3>
            <p className="mt-1 text-zinc-600">
              Sisa = Total Masuk − Terpakai − Rusak ± Penyesuaian (Opname). Pemakaian produksi dicatat otomatis melalui form Batch Produksi.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#155E3E]">2. Catat Stok Masuk (A-01 &amp; A-08)</h3>
            <p className="mt-1 text-zinc-600">
              Klik <strong>+ Stok Masuk</strong> untuk mencatat tepung hasil penepungan (dapat menyertakan nomor lot dan tanggal sangrai) atau pembelian bahan lain beserta tanggal kedaluwarsa.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#155E3E]">3. Hitung Ulang / Opname (A-05 &amp; R-02)</h3>
            <p className="mt-1 text-zinc-600">
              Pengurus dapat mengoreksi selisih fisik timbangan dengan alasan wajib. Sistem menolak penyesuaian yang membuat sisa stok negatif.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#155E3E]">4. Prioritas Kedaluwarsa / FEFO (R-11)</h3>
            <p className="mt-1 text-zinc-600">
              Bahan mudah rusak (telur, margarin, choco chips) dengan tanggal kedaluwarsa terdekat ditandai agar dipakai lebih dulu.
            </p>
          </div>
        </div>

        <div className="flex justify-end border-t border-zinc-200/80 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31]"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
