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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#191C1A]/50 p-4 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-help-title"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E6E3] px-6 py-5">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="h-5 w-5 text-[#164A35]" aria-hidden="true" />
            <h2
              id="modal-help-title"
              className="jj-headline text-[20px] font-bold text-[#191C1A]"
            >
              Panduan Singkat Bahan Baku
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E6E3] bg-white text-[#191C1A] hover:bg-[#F3F4F0]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-6 text-[14px] leading-[20px] text-[#191C1A]">
          <div>
            <h3 className="font-semibold text-[#164A35]">1. Perhitungan Sisa Stok (R-01)</h3>
            <p className="mt-1 text-[#4F5B54]">
              Sisa = Total Masuk − Terpakai − Rusak ± Penyesuaian (Opname). Pemakaian produksi dicatat otomatis melalui form Batch Produksi.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#164A35]">2. Catat Stok Masuk (A-01 &amp; A-08)</h3>
            <p className="mt-1 text-[#4F5B54]">
              Klik <strong>+ Stok Masuk</strong> untuk mencatat tepung hasil penepungan (dapat menyertakan nomor lot dan tanggal sangrai) atau pembelian bahan lain beserta tanggal kedaluwarsa.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#164A35]">3. Hitung Ulang / Opname (A-05 &amp; R-02)</h3>
            <p className="mt-1 text-[#4F5B54]">
              Pengurus dapat mengoreksi selisih fisik timbangan dengan alasan wajib. Sistem menolak penyesuaian yang membuat sisa stok negatif.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#164A35]">4. Prioritas Kedaluwarsa / FEFO (R-11)</h3>
            <p className="mt-1 text-[#4F5B54]">
              Bahan mudah rusak (telur, margarin, choco chips) dengan tanggal kedaluwarsa terdekat ditandai agar dipakai lebih dulu.
            </p>
          </div>
        </div>

        <div className="flex justify-end border-t border-[#E2E6E3] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center rounded-[10px] bg-[#164A35] px-5 text-[14px] font-semibold text-white hover:opacity-95"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
