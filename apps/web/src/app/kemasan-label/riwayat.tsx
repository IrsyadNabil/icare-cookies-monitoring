'use client';

import { useEffect, useState } from 'react';
import { Clock, Trash2, X } from 'lucide-react';
import { formatDateTimeId } from '@/features/bahan-baku/rules';
import { ambilData } from './api';

interface Catatan {
  id?: number;
  record_type?: 'masuk' | 'penyesuaian';
  tanggal: string;
  jenis: string;
  jumlah: number;
  keterangan: string;
  waktu: string | null;
  oleh: string | null;
  peran: string | null;
}

interface Props {
  item: { kode: string; nama: string; jenis: string; satuan: string; sisa: number };
  onClose: () => void;
  canDeleteRecords: boolean;
  canDeleteMaster: boolean;
  onDeleteRecord: (
    recordType: 'masuk' | 'penyesuaian',
    id: number,
  ) => Promise<string | null>;
  onDeleteMaster: () => Promise<string | null>;
}

// Jendela berisi daftar perubahan stok satu barang
export default function Riwayat({
  item,
  onClose,
  canDeleteRecords,
  canDeleteMaster,
  onDeleteRecord,
  onDeleteMaster,
}: Props) {
  const [daftar, setDaftar] = useState<Catatan[] | null>(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setError('');
    ambilData<Catatan[]>(`/history/${item.jenis}/${encodeURIComponent(item.kode)}`)
      .then(setDaftar)
      .catch((e: Error) => setError(e.message));
  }, [item.jenis, item.kode, reloadKey]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const formatTanggal = (nilai: string) =>
    new Date(nilai).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });

  const kapital = (teks: string) => teks.charAt(0) + teks.slice(1).toLowerCase();

  async function handleDeleteRecord(
    recordType: 'masuk' | 'penyesuaian',
    id: number,
  ) {
    const label = recordType === 'masuk' ? 'catatan stok masuk' : 'penyesuaian stok';
    if (
      !window.confirm(
        `Hapus ${label} #${id}? Penghapusan akan ditolak jika membuat stok minus.`,
      )
    ) {
      return;
    }
    const message = await onDeleteRecord(recordType, id);
    if (message) {
      setError(message);
      return;
    }
    setReloadKey((key) => key + 1);
  }

  async function handleDeleteMaster() {
    if (
      !window.confirm(
        `Hapus master ${item.nama}? Penghapusan akan ditolak jika masih ada riwayat stok atau pemakaian.`,
      )
    ) {
      return;
    }
    const message = await onDeleteMaster();
    if (message) setError(message);
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#191C1A]/50 p-4 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-riwayat-stok"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E6E3] px-6 py-5">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-[#164A35]" aria-hidden="true" />
            <div>
              <h2 id="judul-riwayat-stok" className="jj-headline text-[20px] font-bold leading-[28px] text-[#191C1A]">
                Riwayat stok {item.nama}
              </h2>
              <p className="text-[13px] text-[#4F5B54]">
                Sisa sekarang: <strong>{item.sisa} {item.satuan}</strong>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canDeleteMaster && (
              <button
                type="button"
                onClick={() => void handleDeleteMaster()}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-[10px] border border-red-200 bg-white px-3 text-[13px] font-semibold text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Hapus master
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E6E3] bg-white text-[#191C1A] hover:bg-[#F3F4F0]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6">
          {error || !daftar || daftar.length === 0 ? (
            <p className="text-center text-[14px] text-[#4F5B54]">
              {error || (!daftar ? 'Memuat...' : 'Belum ada riwayat.')}
            </p>
          ) : (
            <ul className="divide-y divide-[#E2E6E3] rounded-xl border border-[#E2E6E3]">
              {daftar.map((c, index) => (
                <li key={c.id ?? index} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        c.jumlah < 0 ? 'bg-red-100 text-red-700' : 'bg-[#D2E8DA] text-[#003321]'
                      }`}
                    >
                      {c.jenis}
                    </span>
                    <span className="text-[12px] tabular-nums text-[#4F5B54]">
                      {c.waktu ? formatDateTimeId(c.waktu) : formatTanggal(c.tanggal)}
                    </span>
                  </div>
                  <p className="mt-2 text-[14px] font-medium text-[#191C1A]">
                    <strong className={c.jumlah < 0 ? 'text-red-600' : 'text-[#075B46]'}>
                    {c.jumlah > 0 ? '+' : ''}
                    {c.jumlah} {item.satuan}
                    </strong>
                    {c.keterangan && `, ${c.keterangan}`}
                  </p>
                  {c.waktu && (
                    <p className="mt-1 text-[12px] text-[#4F5B54]">
                      Tanggal stok: {formatTanggal(c.tanggal)}
                    </p>
                  )}
                  {(c.oleh || c.peran) && (
                    <p className="mt-1 text-[12px] text-[#4F5B54]">
                      Dicatat oleh: <strong>{c.oleh ?? kapital(c.peran!)}</strong>
                      {c.oleh && c.peran && ` (${kapital(c.peran)})`}
                    </p>
                  )}
                  {canDeleteRecords &&
                    c.id !== undefined &&
                    c.record_type && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteRecord(c.record_type!, c.id!)}
                        className="mt-3 inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-red-200 px-3 text-[13px] font-semibold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Hapus catatan
                      </button>
                    )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end border-t border-[#E2E6E3] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[#E2E6E3] bg-white px-5 text-[14px] font-semibold text-[#191C1A] hover:bg-[#F3F4F0]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}