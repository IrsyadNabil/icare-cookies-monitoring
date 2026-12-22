'use client';

import { useEffect, useState } from 'react';
import { Calendar, X } from 'lucide-react';
import { parseLocaleNumber, REFERENCE_DATE } from '../rules';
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

const PERISHABLE_CODES = new Set(['TLR-01', 'MRG-01', 'CHP-01']);

export function StokMasukModal({
  open,
  initialKodeBahan,
  masterBahan,
  onClose,
  onSubmit,
}: StokMasukModalProps) {
  const [tanggal, setTanggal] = useState(REFERENCE_DATE);
  const [kodeBahan, setKodeBahan] = useState(
    initialKodeBahan || masterBahan[0]?.kode_bahan || 'TPG-01',
  );
  const [jumlahStr, setJumlahStr] = useState('');
  const [sumber, setSumber] = useState('');
  const [noLot, setNoLot] = useState('');
  const [tglKedaluwarsa, setTglKedaluwarsa] = useState('');
  const [tglSangrai, setTglSangrai] = useState('');
  const [catatan, setCatatan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTanggal(REFERENCE_DATE);
    setKodeBahan(initialKodeBahan || masterBahan[0]?.kode_bahan || 'TPG-01');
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
  const isPerishable = PERISHABLE_CODES.has(kodeBahan);
  const isTepung = kodeBahan === 'TPG-01';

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

    if (!sumber.trim()) {
      setError('Sumber bahan (pemasok / hasil penepungan) wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const err = await onSubmit({
        tanggal,
        kode_bahan: kodeBahan,
        jumlah: Math.round(parsedJumlah * 100) / 100,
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
        aria-labelledby="modal-stok-masuk-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl"
      >
        {/* Header Modal */}
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E6E3] px-6 py-5">
          <h2
            id="modal-stok-masuk-title"
            className="jj-headline text-[20px] font-bold leading-[28px] tracking-[-0.2px] text-[#191C1A]"
          >
            Catat Stok Masuk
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
          {/* Tanggal pencatatan */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="stok-tanggal"
              className="text-[13px] font-medium text-[#191C1A]"
            >
              Tanggal Pencatatan <span className="text-[#BA1A1A]">*</span>
            </label>
            <div className="relative flex items-center">
              <input
                id="stok-tanggal"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                required
                className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] tabular-nums text-[#191C1A] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
              />
            </div>
          </div>

          {/* Material */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="stok-material"
              className="text-[13px] font-medium text-[#191C1A]"
            >
              Material <span className="text-[#BA1A1A]">*</span>
            </label>
            <select
              id="stok-material"
              value={kodeBahan}
              onChange={(e) => setKodeBahan(e.target.value)}
              className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] text-[#191C1A] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
            >
              {masterBahan.map((m) => (
                <option key={m.kode_bahan} value={m.kode_bahan}>
                  {m.nama_bahan} ({m.satuan}) — {m.kode_bahan}
                </option>
              ))}
            </select>
          </div>

          {/* Baris 2 Kolom: Jumlah & Sumber */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="stok-jumlah"
                className="text-[13px] font-medium text-[#191C1A]"
              >
                Jumlah ({satuan}) <span className="text-[#BA1A1A]">*</span>
              </label>
              <input
                id="stok-jumlah"
                type="text"
                inputMode="decimal"
                value={jumlahStr}
                onChange={(e) => setJumlahStr(e.target.value)}
                placeholder="0"
                required
                className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] tabular-nums text-[#191C1A] placeholder-[#717973] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="stok-sumber"
                className="text-[13px] font-medium text-[#191C1A]"
              >
                Sumber <span className="text-[#BA1A1A]">*</span>
              </label>
              <input
                id="stok-sumber"
                type="text"
                value={sumber}
                onChange={(e) => setSumber(e.target.value)}
                placeholder="Pemasok / kelompok tani / penepungan"
                required
                className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] text-[#191C1A] placeholder-[#717973] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {(isTepung
                  ? ['Hasil penepungan KWT', 'Pembelian']
                  : ['Pembelian', 'Pemasok mitra']
                ).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSumber(preset)}
                    className="rounded-full border border-[#E2E6E3] bg-[#F3F4F0] px-2.5 py-0.5 text-[11px] font-medium text-[#4F5B54] transition-colors hover:bg-[#D2E8DA] hover:text-[#003321]"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Baris 2 Kolom: Nomor lot / rak & Tanggal kedaluwarsa */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="stok-lot"
                className="text-[13px] font-medium text-[#191C1A]"
              >
                Nomor Lot / Rak
              </label>
              <input
                id="stok-lot"
                type="text"
                value={noLot}
                onChange={(e) => setNoLot(e.target.value)}
                placeholder="Contoh: LOT-24A / Rak 2"
                className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] text-[#191C1A] placeholder-[#717973] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="stok-kadaluarsa"
                className="text-[13px] font-medium text-[#191C1A]"
              >
                Tanggal Kedaluwarsa{' '}
                {isPerishable && (
                  <span className="text-[12px] font-normal text-[#B45309]">
                    (disarankan untuk bahan mudah rusak)
                  </span>
                )}
              </label>
              <div className="relative flex items-center">
                <input
                  id="stok-kadaluarsa"
                  type="date"
                  value={tglKedaluwarsa}
                  onChange={(e) => setTglKedaluwarsa(e.target.value)}
                  className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] tabular-nums text-[#191C1A] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
                />
              </div>
            </div>
          </div>

          {/* Tanggal sangrai / penepungan (A-06) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="stok-sangrai"
                className="text-[13px] font-medium text-[#191C1A]"
              >
                Tanggal sangrai / penepungan{' '}
                <span className="text-[12px] font-normal text-[#4F5B54]">
                  (opsional)
                </span>
              </label>
              <div className="relative flex items-center">
                <input
                  id="stok-sangrai"
                  type="date"
                  value={tglSangrai}
                  onChange={(e) => setTglSangrai(e.target.value)}
                  className="w-full rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] tabular-nums text-[#191C1A] focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
                />
              </div>
            </div>
            <div className="hidden sm:flex sm:items-end sm:pb-2.5">
              <p className="flex items-center gap-1.5 text-[12px] text-[#4F5B54]">
                <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Membantu ketertelusuran batch tepung sangrai (PIRT).
              </p>
            </div>
          </div>

          {/* Catatan (opsional) */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="stok-catatan"
              className="text-[13px] font-medium text-[#191C1A]"
            >
              Catatan (opsional)
            </label>
            <textarea
              id="stok-catatan"
              rows={3}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Tambahkan keterangan kondisi bahan atau pengiriman"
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
              disabled={submitting}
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
