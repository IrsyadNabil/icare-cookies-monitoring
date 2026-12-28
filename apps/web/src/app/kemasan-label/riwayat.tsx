'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { formatNumberId } from '@/features/bahan-baku/rules';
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

type Saring = 'semua' | 'masuk' | 'produksi' | 'hitung' | 'perubahan';

const GAYA: Record<Exclude<Saring, 'semua'>, string> = {
  masuk: 'bg-[#E8F5F0] text-[#075B46]',
  produksi: 'bg-[#E8EEF9] text-[#1E429F]',
  hitung: 'bg-[#FEF3C7] text-[#92400E]',
  perubahan: 'bg-[#F3E8FF] text-[#6B21A8]',
};

const tipeCatatan = (c: Catatan): Exclude<Saring, 'semua'> =>
  c.record_type === 'masuk'
    ? 'masuk'
    : c.record_type === 'penyesuaian'
      ? 'hitung'
      : c.jumlah === 0
        ? 'perubahan'
        : 'produksi';

interface Props {
  item: { kode: string; nama: string; jenis: string; satuan: string; sisa: number; ukuran?: string; stok_minimum: number };
  role: string;
  onClose: () => void;
  onChanged: (pesan: string) => void;
}

// Jendela detail satu barang: data, ubah, riwayat stok, dan hapus
export default function Riwayat({
  item,
  role,
  onClose,
  onChanged,
}: Props) {
  const bolehKelola = role === 'ADMIN';
  const [edit, setEdit] = useState(false);
  const [nama, setNama] = useState(item.nama);
  const [ukuran, setUkuran] = useState(item.ukuran ?? '');
  const [minimum, setMinimum] = useState(String(item.stok_minimum));
  const [tahapHapus, setTahapHapus] = useState<0 | 1>(0);
  const [pesanGagal, setPesanGagal] = useState('');
  const [proses, setProses] = useState(false);
  const kunci = useRef(false);
  const path = `/master/${item.jenis}/${encodeURIComponent(item.kode)}`;

  const [daftar, setDaftar] = useState<Catatan[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saring, setSaring] = useState<Saring>('semua');

  const muatRiwayat = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const rows = await ambilData<Catatan[]>(
        `/history/${item.jenis}/${encodeURIComponent(item.kode)}`,
      );
      setDaftar(rows);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Gagal memuat riwayat dari server.',
      );
    } finally {
      setLoading(false);
    }
  }, [item.jenis, item.kode]);

  useEffect(() => {
    void muatRiwayat();
  }, [muatRiwayat]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function kirim(method: 'PATCH' | 'DELETE', data: object, pesan: string) {
    if (kunci.current) return;
    kunci.current = true;
    setProses(true);
    setPesanGagal('');
    try {
      await kirimData(path, data, method);
      onChanged(pesan);
    } catch (e) {
      setPesanGagal((e as Error).message);
      setTahapHapus(0);
      setProses(false);
      kunci.current = false;
    }
  }

  const status =
    item.sisa <= 0
      ? ('Habis' as const)
      : item.sisa <= item.stok_minimum + 10
        ? ('Stok menipis' as const)
        : ('Aman' as const);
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

  const angka = (n: number) => `${formatNumberId(n)} ${item.satuan}`;
  const tersaring = (daftar ?? []).filter((c) => saring === 'semua' || tipeCatatan(c) === saring);

  // Rincian di bawah angka, isinya beda untuk tiap jenis catatan
  function rincian(c: Catatan): [string, string | null | undefined][] {
    const oleh = c.oleh ?? (c.peran ? kapital(c.peran) : null);
    const tipe = tipeCatatan(c);
    if (tipe === 'produksi') {
      // Keterangan dari server berbentuk "KODE-BATCH (rusak 2)"
      const cocok = c.keterangan.match(/^(.*) \(rusak ([\d.]+)\)$/);
      const rusak = Number(cocok?.[2] ?? 0);
      return [
        ['Batch', cocok?.[1] ?? c.keterangan],
        ['Dipakai', angka(-c.jumlah - rusak)],
        ['Rusak', angka(rusak)],
      ];
    }
    if (tipe === 'perubahan') {
      return [
        ['Dicatat oleh', oleh],
        ['Catatan', c.keterangan],
      ];
    }
    return [
      ['Dicatat oleh', oleh],
      [tipe === 'hitung' ? 'Alasan' : 'Catatan', c.keterangan],
    ];
  }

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
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#B8C2BC] px-6 py-4">
          <h2 id="judul-detail-barang" className="jj-headline text-[20px] font-bold text-[#191C1A]">
            Riwayat {item.jenis === 'kemasan' ? 'Kemasan' : 'Label'}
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
              Sisa <strong className="text-2xl tabular-nums">{formatNumberId(item.sisa)}</strong> {item.satuan}
            </p>
            <StatusBadge status={status} />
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
                  {proses ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          ) : (
            <>
              <dl className="divide-y divide-[#E2E6E3] rounded-xl border border-[#CBD4CF] bg-white px-4 text-base">
                {[
                  ['Nama', item.nama],
                  ['Kode', item.kode],
                  ['Satuan', item.satuan],
                  ...(item.jenis === 'label' ? [['Ukuran', item.ukuran ?? '-']] : []),
                  ['Stok minimum', angka(item.stok_minimum)],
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
                    Yakin mau hapus {item.nama}?
                    {item.sisa > 0 && ` Masih ada sisa ${item.sisa} ${item.satuan}.`} Riwayatnya tetap
                    tersimpan.
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <button type="button" className={tombolPutih} disabled={proses} onClick={() => setTahapHapus(0)}>
                      Tidak
                    </button>
                    <button
                      type="button"
                      className={tombolMerah}
                      disabled={proses}
                      onClick={(e) => {
                        // Klik ganda pada tombol "Hapus" tidak langsung menghapus
                        if (e.detail > 1) return;
                        kirim('DELETE', {}, `${item.nama} sudah dihapus.`);
                      }}
                    >
                      Ya, hapus
                    </button>
                  </div>
                </div>
                  </div>
                ))}
            </>
          )}

          <h3 className="mb-2 mt-6 text-base font-bold text-[#191C1A]">Riwayat Stok</h3>
          <div className="mb-3 flex flex-wrap gap-2">
            {(
              [
                ['semua', 'Semua'],
                ['masuk', 'Stok Masuk'],
                ['produksi', 'Produksi'],
                ['hitung', 'Hitung Ulang'],
                ['perubahan', 'Perubahan'],
              ] as const
            ).map(([key, teks]) => (
              <button
                key={key}
                type="button"
                aria-pressed={saring === key}
                onClick={() => setSaring(key)}
                className={`rounded-xl border px-3 py-2 text-base font-medium ${
                  saring === key ? 'border-[#075B46] bg-[#075B46] text-white' : 'border-[#E1E8E4] bg-white text-[#556B65]'
                }`}
              >
                {teks}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="text-center text-base text-[#4F5B54]">Memuat riwayat...</p>
          ) : error ? (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 px-4 py-4 text-center text-base text-red-700"
            >
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void muatRiwayat()}
                className="mt-3 inline-flex min-h-[40px] items-center rounded-lg border border-red-300 bg-white px-4 text-sm font-semibold text-red-800 hover:bg-red-50"
              >
                Coba lagi
              </button>
            </div>
          ) : tersaring.length === 0 ? (
            <p className="text-center text-base text-[#4F5B54]">Belum ada riwayat.</p>
          ) : (
            <ul className="max-h-[360px] space-y-3 overflow-y-auto rounded-xl bg-[#F5F7F5] p-3">
              {tersaring.map((c, index) => {
                const tipe = tipeCatatan(c);
                const labelTipe =
                  tipe === 'masuk'
                    ? 'Stok Masuk'
                    : tipe === 'hitung'
                      ? 'Hitung Ulang'
                      : tipe === 'perubahan'
                        ? c.jenis
                        : 'Produksi';
                return (
                  <li
                    key={c.id !== undefined ? `${tipe}-${c.id}` : `${tipe}-${index}`}
                    className="rounded-xl border border-[#D5DDD8] bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className={`rounded-full px-3 py-1 text-sm font-bold ${GAYA[tipe]}`}>
                        {labelTipe}
                      </span>
                      <span className="text-base text-[#4F5B54]">{formatWaktu(c)}</span>
                    </div>
                    {c.jumlah !== 0 && (
                      <p className={`mt-2 text-2xl font-bold tabular-nums ${c.jumlah < 0 ? 'text-red-600' : 'text-[#075B46]'}`}>
                        {c.jumlah > 0 ? '+' : ''}
                        {angka(c.jumlah)}
                      </p>
                    )}
                    <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-[#E2E6E3] pt-3 sm:grid-cols-2">
                      {rincian(c)
                        .filter(([, isi]) => isi)
                        .map(([judul, isi]) => (
                          <div key={judul} className={judul === 'Catatan' || judul === 'Alasan' ? 'sm:col-span-2' : ''}>
                            <dt className="text-sm text-[#66736C]">{judul}</dt>
                            <dd className="break-words text-base font-semibold text-[#172B27]">{isi}</dd>
                          </div>
                        ))}
                    </dl>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}