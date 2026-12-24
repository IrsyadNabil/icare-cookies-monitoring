'use client';

import { useEffect, useState } from 'react';
import { Clock, X } from 'lucide-react';
import { formatDateTimeId } from '@/features/bahan-baku/rules';
import { ambilData, kirimData } from './api';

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
  item: { kode: string; nama: string; jenis: string; satuan: string; sisa: number; ukuran?: string; stok_minimum: number };
  role: string;
  onClose: () => void;
  onChanged: (pesan: string) => void;
  canDeleteRecords: boolean;
  onDeleteRecord: (recordType: 'masuk' | 'penyesuaian', id: number) => Promise<string | null>;
}

// Jendela detail satu barang: data, ubah, riwayat stok, dan hapus
export default function Riwayat({
  item,
  role,
  onClose,
  onChanged,
  canDeleteRecords,
  onDeleteRecord,
}: Props) {
  const bolehKelola = role === 'ADMIN';
  const [edit, setEdit] = useState(false);
  const [nama, setNama] = useState(item.nama);
  const [ukuran, setUkuran] = useState(item.ukuran ?? '');
  const [minimum, setMinimum] = useState(String(item.stok_minimum));
  const [tahapHapus, setTahapHapus] = useState<0 | 1 | 2>(0);
  const [pesanGagal, setPesanGagal] = useState('');
  const [proses, setProses] = useState(false);
  const path = `/master/${item.jenis}/${encodeURIComponent(item.kode)}`;

  const [daftar, setDaftar] = useState<Catatan[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    ambilData<Catatan[]>(`/history/${item.jenis}/${encodeURIComponent(item.kode)}`)
      .then(setDaftar)
      .catch((e: Error) => setError(e.message));
  }, [item.jenis, item.kode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function kirim(method: 'PATCH' | 'DELETE', data: object, pesan: string) {
    setProses(true);
    setPesanGagal('');
    try {
      await kirimData(path, role, data, method);
      onChanged(pesan);
    } catch (e) {
      setPesanGagal((e as Error).message);
      setTahapHapus(0);
      setProses(false);
    }
  }

  const status = item.sisa <= 0 ? 'Stok habis' : item.sisa < item.stok_minimum ? 'Stok menipis' : 'Aman';
  const warnaStatus =
    item.sisa <= 0
      ? 'bg-red-600 text-white'
      : item.sisa < item.stok_minimum
        ? 'bg-[#F5BD28] text-[#172B27]'
        : 'bg-[#E8F5F0] text-[#075B46]';
  const tombol = 'inline-flex min-h-[44px] items-center justify-center rounded-xl border px-5 text-base font-semibold disabled:opacity-50';
  const tombolPutih = `${tombol} border-[#172B27]/25 bg-white text-[#172B27] hover:bg-[#F5F7F5]`;
  const tombolHijau = `${tombol} border-[#075B46] bg-[#075B46] text-white hover:bg-[#07966D]`;
  const tombolMerah = `${tombol} border-red-600 bg-red-600 text-white hover:bg-red-700`;
  const isian =
    'mt-1 w-full rounded-xl border border-[#BCC8C1] bg-[#F5F7F5] px-3 py-2.5 text-base font-normal focus:border-[#075B46] focus:outline-none focus:ring-2 focus:ring-[#07966D]';

  const formatWaktu = (c: Catatan) =>
    new Date(c.waktu ?? c.tanggal).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      ...(c.waktu ? { hour: '2-digit', minute: '2-digit' } : {}),
    });

  const kapital = (teks: string) => teks.charAt(0) + teks.slice(1).toLowerCase();

  function batalEdit() {
    setEdit(false);
    setTahapHapus(0);
    setNama(item.nama);
    setUkuran(item.ukuran ?? '');
    setMinimum(String(item.stok_minimum));
    setPesanGagal('');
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
        aria-labelledby="judul-detail-barang"
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#B8C2BC] px-6 py-4">
          <h2 id="judul-detail-barang" className="jj-headline text-[20px] font-bold text-[#191C1A]">
            Detail {item.jenis === 'kemasan' ? 'Kemasan' : 'Label'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E6E3] bg-white text-[#191C1A] hover:bg-[#F3F4F0]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          {pesanGagal && (
            <p role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-base text-red-700">
              {pesanGagal}
            </p>
          )}

          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-lg">
              Sisa <strong className="text-2xl tabular-nums">{item.sisa}</strong> {item.satuan}
            </p>
            <span className={`rounded-full px-3 py-1 text-sm font-semibold ${warnaStatus}`}>{status}</span>
          </div>

          {edit ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!nama.trim() || minimum === '') {
                  setPesanGagal('Nama dan stok minimum wajib diisi.');
                  return;
                }
                kirim('PATCH', { nama, ukuran, stok_minimum: Number(minimum) }, 'Data barang sudah diubah.');
              }}
            >
              <label className="block text-base font-semibold">
                Nama barang
                <input className={isian} value={nama} onChange={(e) => setNama(e.target.value)} />
              </label>
              {item.jenis === 'label' && (
                <label className="block text-base font-semibold">
                  Ukuran
                  <input className={isian} value={ukuran} onChange={(e) => setUkuran(e.target.value)} />
                </label>
              )}
              <label className="block text-base font-semibold">
                Stok minimum ({item.satuan})
                <input
                  className={isian}
                  inputMode="numeric"
                  value={minimum}
                  onChange={(e) => /^\d*$/.test(e.target.value) && setMinimum(e.target.value)}
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <button type="button" className={tombolPutih} onClick={batalEdit}>
                  Batal
                </button>
                <button type="submit" disabled={proses} className={tombolHijau}>
                  Simpan
                </button>
              </div>
            </form>
          ) : (
            <>
              <dl className="divide-y divide-[#E2E6E3] rounded-xl border border-[#CBD4CF] bg-white px-4 text-base">
                {[
                  ['Nama', item.nama],
                  ...(item.jenis === 'label' ? [['Ukuran', item.ukuran ?? '-']] : []),
                  ['Stok minimum', `${item.stok_minimum} ${item.satuan}`],
                ].map(([judul, isi]) => (
                  <div key={judul} className="flex justify-between gap-4 py-2.5">
                    <dt className="text-[#4F5B54]">{judul}</dt>
                    <dd className="text-right font-semibold">{isi}</dd>
                  </div>
                ))}
              </dl>
              {bolehKelola &&
                (tahapHapus === 0 ? (
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      className={`${tombol} border-[#F5BD28] bg-[#FEF3C7] text-[#172B27] transition-colors hover:bg-[#FCD34D]`}
                      onClick={() => setEdit(true)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className={`${tombol} border-red-300 bg-red-100 text-red-700 transition-colors hover:border-red-400 hover:bg-red-300 hover:text-red-900`}
                      onClick={() => {
                        setPesanGagal('');
                        setTahapHapus(1);
                      }}
                    >
                      Hapus
                    </button>
                  </div>
                ) : (
                  <div className="mt-3">
                <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4">
                  <p className="text-base font-semibold text-red-700">
                    {tahapHapus === 1
                      ? `Yakin mau hapus ${item.nama}?${item.sisa > 0 ? ` Masih ada sisa ${item.sisa} ${item.satuan}.` : ''}`
                      : `Sekali lagi: ${item.nama} akan dihapus dari daftar. Riwayatnya tetap tersimpan.`}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <button type="button" className={tombolPutih} disabled={proses} onClick={() => setTahapHapus(0)}>
                      Tidak
                    </button>
                    {tahapHapus === 1 ? (
                      <button key="lanjut" type="button" className={tombolMerah} onClick={() => setTahapHapus(2)}>
                        Ya, hapus
                      </button>
                    ) : (
                      <button
                        key="hapus"
                        type="button"
                        className={tombolMerah}
                        disabled={proses}
                        onClick={(e) => {
                          // Klik ganda tidak dihitung sebagai konfirmasi kedua
                          if (e.detail > 1) return;
                          kirim('DELETE', {}, `${item.nama} sudah dihapus.`);
                        }}
                      >
                        Hapus sekarang
                      </button>
                    )}
                  </div>
                </div>
                  </div>
                ))}
            </>
          )}

          <h3 className="mb-2 mt-6 text-base font-bold text-[#191C1A]">Riwayat Stok</h3>
          {error || !daftar || daftar.length === 0 ? (
            <p className="text-center text-base text-[#4F5B54]">
              {error || (!daftar ? 'Memuat...' : 'Belum ada riwayat.')}
            </p>
          ) : (
            <ul className="divide-y divide-[#9AA8A0] overflow-hidden rounded-xl border border-[#9AA8A0] bg-[#EEF0EF] shadow-md">
              {daftar.map((c, index) => (
                <li key={index} className="px-4 py-2">
                  <div className="flex flex-wrap justify-between gap-x-3">
                    <span className="text-base font-semibold">{c.jenis}</span>
                    <span className="text-sm tabular-nums text-[#37413B]">{formatWaktu(c)}</span>
                  </div>
                  <p className="text-sm text-[#37413B]">
                    <strong className={`text-base ${c.jumlah < 0 ? 'text-red-600' : 'text-[#075B46]'}`}>
                      {c.jumlah > 0 ? '+' : ''}
                      {c.jumlah} {item.satuan}
                    </strong>
                    {(c.oleh || c.peran) && ` · oleh ${c.oleh ?? kapital(c.peran!)}`}
                  </p>
                  {canDeleteRecords && c.id !== undefined && c.record_type && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm('Hapus catatan ini?')) return;
                        const gagal = await onDeleteRecord(c.record_type!, c.id!);
                        if (gagal) setPesanGagal(gagal);
                        else onChanged('Catatan berhasil dihapus.');
                      }}
                      className="mt-1 min-h-[40px] rounded-lg border border-red-200 px-3 text-sm font-semibold text-red-700 hover:bg-red-50"
                    >
                      Hapus catatan
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}