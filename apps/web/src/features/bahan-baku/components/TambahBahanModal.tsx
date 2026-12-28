'use client';

import { useEffect, useState } from 'react';
import { Info, X } from 'lucide-react';
import { parseLocaleNumber } from '../rules';
import type { MasterBahan } from '../types';

interface TambahBahanModalProps {
  open: boolean;
  canManage: boolean;
  onClose: () => void;
  onSubmit: (item: MasterBahan) => Promise<string | null> | string | null;
}

const SATUAN_PRESETS = ['kg', 'gram', 'liter', 'pcs'] as const;

export function TambahBahanModal({
  open,
  canManage,
  onClose,
  onSubmit,
}: TambahBahanModalProps) {
  const [kodeBahan, setKodeBahan] = useState('');
  const [namaBahan, setNamaBahan] = useState('');
  const [satuan, setSatuan] = useState('kg');
  const [stokMinStr, setStokMinStr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKodeBahan('');
    setNamaBahan('');
    setSatuan('kg');
    setStokMinStr('');
    setError(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const cleanSatuan = satuan.trim() || 'kg';

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!canManage) {
      setError('Hanya peran Admin yang dapat menambahkan master bahan baku.');
      return;
    }

    const cleanKode = kodeBahan.trim().toUpperCase();
    const cleanNama = namaBahan.trim();

    if (!cleanKode) {
      setError('Kode bahan wajib diisi.');
      return;
    }

    if (!/^[A-Z0-9-]+$/.test(cleanKode)) {
      setError('Kode bahan hanya boleh berisi huruf, angka, dan tanda hubung (-).');
      return;
    }

    if (!cleanNama) {
      setError('Nama bahan baku wajib diisi.');
      return;
    }

    if (!satuan.trim()) {
      setError('Satuan baku wajib diisi.');
      return;
    }

    const parsedMin = parseLocaleNumber(stokMinStr);
    if (!Number.isFinite(parsedMin) || parsedMin < 0) {
      setError('Stok minimum harus berupa angka 0 atau lebih.');
      return;
    }

    setSubmitting(true);
    try {
      const err = await onSubmit({
        kode_bahan: cleanKode,
        nama_bahan: cleanNama,
        satuan: satuan.trim(),
        stok_minimum: Math.round(parsedMin * 100) / 100,
      });

      if (err) {
        setError(err);
        return;
      }

      onClose();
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
        aria-labelledby="modal-tambah-bahan-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl"
      >
        {/* Header Modal */}
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E6E3] px-6 py-5">
          <h2
            id="modal-tambah-bahan-title"
            className="jj-headline text-[20px] font-bold leading-[28px] tracking-[-0.2px] text-[#191C1A]"
          >
            Tambah Bahan Baku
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
          {/* Baris 2 Kolom: Kode Bahan & Satuan */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="tambah-kode-bahan"
                className="text-[13px] font-medium text-[#191C1A]"
              >
                Kode Bahan <span className="text-[#BA1A1A]">*</span>
              </label>
              <input
                id="tambah-kode-bahan"
                type="text"
                value={kodeBahan}
                onChange={(e) => setKodeBahan(e.target.value.toUpperCase())}
                placeholder="Contoh: BHN-06"
                required
                className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] uppercase text-[#191C1A] placeholder-[#717973] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="tambah-satuan-bahan"
                className="text-[13px] font-medium text-[#191C1A]"
              >
                Satuan Baku <span className="text-[#BA1A1A]">*</span>
              </label>
              <input
                id="tambah-satuan-bahan"
                type="text"
                value={satuan}
                onChange={(e) => setSatuan(e.target.value)}
                placeholder="kg"
                required
                className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] text-[#191C1A] placeholder-[#717973] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {SATUAN_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSatuan(preset)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      satuan.trim().toLowerCase() === preset
                        ? 'border-[#164A35] bg-[#164A35] text-white'
                        : 'border-[#E2E6E3] bg-[#F3F4F0] text-[#4F5B54] hover:bg-[#D2E8DA] hover:text-[#003321]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Nama Bahan Baku */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="tambah-nama-bahan"
              className="text-[13px] font-medium text-[#191C1A]"
            >
              Nama Bahan Baku <span className="text-[#BA1A1A]">*</span>
            </label>
            <input
              id="tambah-nama-bahan"
              type="text"
              value={namaBahan}
              onChange={(e) => setNamaBahan(e.target.value)}
              placeholder="Contoh: Susu bubuk full cream"
              required
              className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] text-[#191C1A] placeholder-[#717973] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
            />
          </div>

          {/* Baris 2 Kolom: Stok Minimum & Keterangan Aturan R-05 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="tambah-stok-min"
                className="text-[13px] font-medium text-[#191C1A]"
              >
                Stok Minimum ({cleanSatuan}){' '}
                <span className="text-[#BA1A1A]">*</span>
              </label>
              <input
                id="tambah-stok-min"
                type="text"
                inputMode="decimal"
                value={stokMinStr}
                onChange={(e) => setStokMinStr(e.target.value)}
                placeholder="Contoh: 5"
                required
                className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] tabular-nums text-[#191C1A] placeholder-[#717973] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
              />
            </div>

            <div className="flex items-end">
              <div className="w-full rounded-[10px] border border-[#E2E6E3] bg-[#F3F4F0] px-4 py-2.5 text-[12px] leading-[18px] text-[#4F5B54]">
                Batas peringatan <strong>Stok menipis</strong> (R-05). Status
                berubah kuning hingga 10 unit di atas angka ini. Stok 0
                berstatus <strong>Habis</strong>.
              </div>
            </div>
          </div>

          {/* Informasi Alur Stok Awal */}
          <div className="flex items-start gap-2.5 rounded-[10px] border border-[#E2E6E3] bg-[#F3F4F0] px-4 py-3 text-[13px] leading-[19px] text-[#4F5B54]">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-[#164A35]"
              aria-hidden="true"
            />
            <span>
              Bahan baru akan tercatat dengan sisa awal{' '}
              <strong>0 {cleanSatuan}</strong>. Penerimaan stok pertama dapat
              langsung dicatat melalui tombol <strong>+ Stok</strong> di baris
              tabel.
            </span>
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
              disabled={!canManage || submitting}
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
