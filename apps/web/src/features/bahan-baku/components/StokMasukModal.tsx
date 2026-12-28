'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useKonfirmasi } from '@/components/Konfirmasi';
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

const PERISHABLE_CODES = new Set(['BHN-04', 'BHN-03', 'BHN-05']);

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
  const isPerishable = PERISHABLE_CODES.has(kodeBahan);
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

    const jumlah = Math.round(parsedJumlah * 100) / 100;
    const setuju = await konfirmasi({
      judul: 'Simpan stok masuk?',
      rincian: [
        ['Bahan', selectedMaster?.nama_bahan ?? kodeBahan],
        ['Tanggal', tanggal],
        ['Jumlah masuk', `${jumlah.toLocaleString('id-ID')} ${satuan}`],
        ['Sumber', sumber],
      ],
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
    'mt-1 w-full rounded-xl border border-[#E1E8E4] bg-[#F5F7F5] px-3 py-2.5 text-base text-[#172B27]';
  const label = 'block text-base font-medium text-[#556B65]';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#191C1A]/50 p-4 sm:p-6"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E1E8E4] px-6 py-4">
          <h2 className="text-lg font-bold text-[#172B27]">Catat Stok Masuk</h2>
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
          <div className="text-lg font-bold text-[#172B27]">{selectedMaster?.nama_bahan}</div>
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
            Tanggal Kedaluwarsa {isPerishable && <span className="text-[#B45309]">(sebaiknya diisi)</span>}
            <input type="date" value={tglKedaluwarsa} onChange={(e) => setTglKedaluwarsa(e.target.value)} className={isian} />
          </label>
          <label className={label}>
            Catatan
            <input type="text" placeholder="Keterangan" value={catatan} onChange={(e) => setCatatan(e.target.value)} className={isian} />
          </label>
          <details>
            <summary className="cursor-pointer py-2 text-base font-semibold text-[#075B46]">Isian tambahan (boleh kosong)</summary>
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
          <button type="submit" disabled={submitting} className="w-full rounded-xl bg-[#07966D] py-3 text-base font-semibold text-white hover:bg-[#075B46] disabled:opacity-50">
            {submitting ? 'Menyimpan...' : 'Simpan Stok Masuk'}
          </button>
        </form>
      </div>
      {dialogKonfirmasi}
    </div>
  );
}