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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-tambah-bahan-title"
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-zinc-200/80 bg-white shadow-xl"
      >
        {/* Header Modal */}
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 px-6 py-4">
          <h2
            id="modal-tambah-bahan-title"
            className="text-lg font-bold text-zinc-900"
          >
            Tambah Bahan Baku
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form Modal */}
        <form
          onSubmit={handleFormSubmit}
          className="flex flex-col gap-4 overflow-y-auto p-6"
        >
          {/* Baris 2 Kolom: Kode Bahan & Satuan */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="tambah-kode-bahan"
                className="text-sm font-semibold text-zinc-900"
              >
                Kode Bahan <span className="text-rose-600">*</span>
              </label>
              <input
                id="tambah-kode-bahan"
                type="text"
                value={kodeBahan}
                onChange={(e) => setKodeBahan(e.target.value.toUpperCase())}
                placeholder="Contoh: BHN-06"
                required
                className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm uppercase text-zinc-900 placeholder:text-zinc-400 focus:border-[#155E3E] focus:outline-none sm:text-base"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="tambah-satuan-bahan"
                className="text-sm font-semibold text-zinc-900"
              >
                Satuan Baku <span className="text-rose-600">*</span>
              </label>
              <input
                id="tambah-satuan-bahan"
                type="text"
                value={satuan}
                onChange={(e) => setSatuan(e.target.value)}
                placeholder="kg"
                required
                className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#155E3E] focus:outline-none sm:text-base"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {SATUAN_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSatuan(preset)}
                    className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                      satuan.trim().toLowerCase() === preset
                        ? 'border-[#155E3E] bg-[#155E3E] text-white'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-emerald-200 hover:bg-emerald-50 hover:text-[#155E3E]'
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
              className="text-sm font-semibold text-zinc-900"
            >
              Nama Bahan Baku <span className="text-rose-600">*</span>
            </label>
            <input
              id="tambah-nama-bahan"
              type="text"
              value={namaBahan}
              onChange={(e) => setNamaBahan(e.target.value)}
              placeholder="Contoh: Susu bubuk full cream"
              required
              className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#155E3E] focus:outline-none sm:text-base"
            />
          </div>

          {/* Baris 2 Kolom: Stok Minimum & Keterangan Aturan R-05 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="tambah-stok-min"
                className="text-sm font-semibold text-zinc-900"
              >
                Stok Minimum ({cleanSatuan}){' '}
                <span className="text-rose-600">*</span>
              </label>
              <input
                id="tambah-stok-min"
                type="text"
                inputMode="decimal"
                value={stokMinStr}
                onChange={(e) => setStokMinStr(e.target.value)}
                placeholder="Contoh: 5"
                required
                className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm tabular-nums text-zinc-900 placeholder:text-zinc-400 focus:border-[#155E3E] focus:outline-none sm:text-base"
              />
            </div>

            <div className="flex items-end">
              <div className="w-full rounded-2xl border border-zinc-200/80 bg-zinc-50 px-4 py-2.5 text-xs leading-relaxed text-zinc-600">
                Batas peringatan <strong>Stok menipis</strong> (R-05). Status
                berubah kuning hingga 10 unit di atas angka ini. Stok 0
                berstatus <strong>Habis</strong>.
              </div>
            </div>
          </div>

          {/* Informasi Alur Stok Awal */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-zinc-200/80 bg-zinc-50 px-4 py-3 text-xs leading-relaxed text-zinc-600">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-[#155E3E]"
              aria-hidden="true"
            />
            <span>
              Bahan baru akan tercatat dengan sisa awal{' '}
              <strong>0 {cleanSatuan}</strong>. Penerimaan stok pertama dapat
              langsung dicatat melalui tombol <strong>+ Stok Masuk</strong> di baris
              tabel.
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
            >
              {error}
            </div>
          )}

          {/* Tombol Aksi Modal */}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!canManage || submitting}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
