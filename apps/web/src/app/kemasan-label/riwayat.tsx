'use client';

import { useEffect, useState } from 'react';
import { ambilData } from './api';

interface Catatan {
  tanggal: string;
  jenis: string;
  jumlah: number;
  keterangan: string;
  waktu: string | null;
  oleh: string | null;
}

interface Props {
  item: { kode: string; nama: string; jenis: string; satuan: string; sisa: number };
  onClose: () => void;
}

// Jendela berisi daftar perubahan stok satu barang
export default function Riwayat({ item, onClose }: Props) {
  const [daftar, setDaftar] = useState<Catatan[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    ambilData<Catatan[]>(`/history/${item.jenis}/${encodeURIComponent(item.kode)}`)
      .then(setDaftar)
      .catch((e: Error) => setError(e.message));
  }, [item.jenis, item.kode]);

  const formatTanggal = (nilai: string) =>
    new Date(nilai).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

  const formatJam = (nilai: string) =>
    new Date(nilai).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4">
      <div className="bg-[#F5F7F5] rounded-2xl overflow-hidden w-full max-w-lg max-h-[85vh] flex flex-col text-[#172B27]">
        {/* Kepala hijau */}
        <div className="bg-[#075B46] text-white p-5">
          <div className="flex justify-between items-start gap-3">
            <div>
              <p className="text-base">Riwayat stok</p>
              <h2 className="text-xl font-bold">{item.nama}</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-white text-[#075B46] text-base font-semibold"
            >
              Tutup
            </button>
          </div>
          <p className="mt-3 text-base">
            Sisa sekarang{' '}
            <strong className="text-2xl">
              {item.sisa} {item.satuan}
            </strong>
          </p>
        </div>

        {/* Daftar riwayat */}
        <div className="overflow-y-auto p-4 space-y-3">
          {error && <p>{error}</p>}
          {!error && !daftar && <p>Memuat...</p>}
          {daftar?.length === 0 && <p>Belum ada riwayat.</p>}
          {daftar?.map((c, index) => (
            <div
              key={index}
              className="bg-white rounded-xl border-l-4 border-[#07966D] p-4 flex justify-between gap-4"
            >
              <div>
                <p className="font-semibold text-[#075B46]">{c.jenis}</p>
                <p className="text-base">{formatTanggal(c.tanggal)}</p>
                {c.keterangan && <p className="text-base">{c.keterangan}</p>}
                {c.waktu && (
                  <p className="text-base text-[#556B65] mt-1">
                    Dicatat {formatTanggal(c.waktu)}, {formatJam(c.waktu)}
                    {c.oleh && ` oleh ${c.oleh.charAt(0)}${c.oleh.slice(1).toLowerCase()}`}
                  </p>
                )}
              </div>
              <p className="font-bold text-lg whitespace-nowrap">
                {c.jumlah > 0 ? '+' : ''}
                {c.jumlah} {item.satuan}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}