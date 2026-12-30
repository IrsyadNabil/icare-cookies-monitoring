'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { gramDariNama, namaTanpaBerat } from '@cookies/shared';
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
  masuk: 'bg-emerald-50 text-[#155E3E]',
  produksi: 'bg-sky-50 text-sky-800',
  hitung: 'bg-amber-50 text-amber-800',
  perubahan: 'bg-purple-50 text-purple-800',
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
  const kemasan = item.jenis === 'kemasan';
  const namaAwal = kemasan ? namaTanpaBerat(item.nama) : item.nama;
  const beratAwal = String(gramDariNama(item.nama) ?? '');
  const [nama, setNama] = useState(namaAwal);
  const [berat, setBerat] = useState(beratAwal);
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
      : item.sisa < item.stok_minimum
        ? ('Stok menipis' as const)
        : ('Aman' as const);
  const tombol = 'inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border px-5 text-sm font-semibold transition disabled:opacity-50';
  const tombolPutih = `${tombol} border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-50`;
  const tombolHijau = `${tombol} border-[#155E3E] bg-[#155E3E] text-white hover:bg-[#104A31]`;
  const tombolMerah = `${tombol} border-rose-600 bg-rose-600 text-white hover:bg-rose-700`;
  const isian =
    'mt-1.5 min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm font-normal text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base';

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
    setNama(namaAwal);
    setBerat(beratAwal);
    setUkuran(item.ukuran ?? '');
    setMinimum(String(item.stok_minimum));
    setPesanGagal('');
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/35 p-4 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-detail-barang"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-zinc-200/80 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-zinc-200/80 px-6 py-4">
          <h2 id="judul-detail-barang" className="text-lg font-bold text-zinc-900">
            Riwayat {item.jenis === 'kemasan' ? 'Kemasan' : 'Label'}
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

        <div className="overflow-y-auto p-6">
          {pesanGagal && (
            <p role="alert" className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
              {pesanGagal}
            </p>
          )}

          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-base text-zinc-700">
              Sisa <strong className="text-2xl tabular-nums text-zinc-900">{formatNumberId(item.sisa)}</strong> {item.satuan}
            </p>
            <StatusBadge status={status} />
          </div>

          {edit ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!nama.trim() || minimum === '') {
                  setPesanGagal('Nama dan stok minimum wajib diisi.');
                  return;
                }
                if (kemasan && !(Number(berat) > 0)) {
                  setPesanGagal('Berat kemasan (gram) wajib diisi.');
                  return;
                }
                const namaSimpan = kemasan ? `${namaTanpaBerat(nama)} ${Number(berat)} g`.trim() : nama;
                kirim('PATCH', { nama: namaSimpan, ukuran, stok_minimum: Number(minimum) }, 'Data barang sudah diubah.');
              }}
            >
              <label className="block text-sm font-semibold text-zinc-900">
                Nama barang
                <input className={isian} value={nama} onChange={(e) => setNama(e.target.value)} />
              </label>
              {kemasan && (
                <label className="block text-sm font-semibold text-zinc-900">
                  Berat (gram)
                  <input
                    className={isian}
                    inputMode="numeric"
                    value={berat}
                    onChange={(e) => /^\d*$/.test(e.target.value) && setBerat(e.target.value)}
                  />
                </label>
              )}
              {item.jenis === 'label' && (
                <label className="block text-sm font-semibold text-zinc-900">
                  Ukuran
                  <input className={isian} value={ukuran} onChange={(e) => setUkuran(e.target.value)} />
                </label>
              )}
              <label className="block text-sm font-semibold text-zinc-900">
                Stok minimum ({item.satuan})
                <input
                  className={isian}
                  inputMode="numeric"
                  value={minimum}
                  onChange={(e) => /^\d*$/.test(e.target.value) && setMinimum(e.target.value)}
                />
              </label>

              <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:justify-end">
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
              <dl className="divide-y divide-zinc-200/80 rounded-2xl border border-zinc-200/80 bg-white px-4 text-sm sm:text-base">
                {[
                  ['Nama', item.nama],
                  ['Kode', item.kode],
                  ['Satuan', item.satuan],
                  ...(item.jenis === 'label' ? [['Ukuran', item.ukuran ?? '-']] : []),
                  ['Stok minimum', angka(item.stok_minimum)],
                ].map(([judul, isi]) => (
                  <div key={judul} className="flex justify-between gap-4 py-2.5">
                    <dt className="text-zinc-500">{judul}</dt>
                    <dd className="text-right font-semibold text-zinc-900">{isi}</dd>
                  </div>
                ))}
              </dl>
              {bolehKelola &&
                (tahapHapus === 0 ? (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      className={tombolPutih}
                      onClick={() => setEdit(true)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className={`${tombol} border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}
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
                    <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
                      <p className="text-sm font-semibold text-rose-800">
                        Yakin mau hapus {item.nama}?
                        {item.sisa > 0 && ` Masih ada sisa ${item.sisa} ${item.satuan}.`} Riwayatnya tetap
                        tersimpan.
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                        <button type="button" className={tombolPutih} disabled={proses} onClick={() => setTahapHapus(0)}>
                          Batal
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
                          Ya, Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
            </>
          )}

          <h3 className="mb-2 mt-6 text-base font-bold text-zinc-900">Riwayat Stok</h3>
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
                className={`min-h-[38px] cursor-pointer rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
                  saring === key ? 'border-[#155E3E] bg-[#155E3E] text-white' : 'border-zinc-200 bg-white text-zinc-600 hover:border-emerald-200 hover:text-[#155E3E]'
                }`}
              >
                {teks}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="text-center text-sm text-zinc-500">Memuat riwayat...</p>
          ) : error ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4 text-center text-sm text-rose-800"
            >
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void muatRiwayat()}
                className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center rounded-full border border-rose-300 bg-white px-4 text-sm font-semibold text-rose-800 transition hover:bg-rose-50"
              >
                Coba lagi
              </button>
            </div>
          ) : tersaring.length === 0 ? (
            <p className="text-center text-sm text-zinc-500">Belum ada riwayat.</p>
          ) : (
            <ul className="max-h-[360px] space-y-3 overflow-y-auto rounded-2xl bg-zinc-50 p-3">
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
                    className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className={`rounded-full px-3 py-1 text-xs font-bold ${GAYA[tipe]}`}>
                        {labelTipe}
                      </span>
                      <span className="text-sm text-zinc-500">{formatWaktu(c)}</span>
                    </div>
                    {c.jumlah !== 0 && (
                      <p className={`mt-2 text-2xl font-bold tabular-nums ${c.jumlah < 0 ? 'text-rose-600' : 'text-[#155E3E]'}`}>
                        {c.jumlah > 0 ? '+' : ''}
                        {angka(c.jumlah)}
                      </p>
                    )}
                    <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-zinc-100 pt-3 sm:grid-cols-2">
                      {rincian(c)
                        .filter(([, isi]) => isi)
                        .map(([judul, isi]) => (
                          <div key={judul} className={judul === 'Catatan' || judul === 'Alasan' ? 'sm:col-span-2' : ''}>
                            <dt className="text-xs text-zinc-500">{judul}</dt>
                            <dd className="break-words text-sm font-semibold text-zinc-900">{isi}</dd>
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