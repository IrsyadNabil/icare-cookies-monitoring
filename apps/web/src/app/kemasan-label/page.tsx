'use client';

import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useKonfirmasi } from '@/components/Konfirmasi';
import { ShowMoreControl } from '@/components/ShowMoreControl';
import { StatusBadge } from '@/components/StatusBadge';
import { useSessionQuery } from '@/features/auth';
import { ambilData, kirimData, hariIni } from './api';
import Riwayat from './riwayat';

type ItemType = 'kemasan' | 'label';
type FilterType = 'all' | 'kemasan' | 'label' | 'low';
type DrawerMode = 'masuk' | 'opname' | 'master' | null;
type UserRole = 'ADMIN' | 'PENGURUS' | 'OPERATOR' | 'PEMBINA';

interface StockItem {
  kode: string;
  nama: string;
  jenis: ItemType;
  ukuran?: string;
  satuan: string;
  masuk: number;
  terpakai: number;
  rusak: number;
  penyesuaian: number;
  sisa: number;
  stok_minimum: number;
  terakhir_diubah: string | null;
}

// Bentuk data sama persis dengan yang dikirim API
interface BatchReconciliation {
  kode_batch: string;
  produk: string;
  kode_kemasan: string | null;
  kemasan_terisi: number;
  label_terpakai: number;
  selisih: number;
}

// Jumlah baris awal sebelum tombol "Tampilkan lebih banyak" ditekan
const BARIS_AWAL = 10;

type Urutan = 'terbaru' | 'terlama' | 'nama' | 'nama-za' | 'sedikit';

// Waktu terakhir diubah dalam angka, supaya bisa dibandingkan
const waktuUbah = (item: StockItem) =>
  item.terakhir_diubah ? new Date(item.terakhir_diubah).getTime() : 0;

const CARD_SHADOW =
  'shadow-[0_4px_16px_-2px_rgba(23,43,39,0.09),0_1px_4px_-1px_rgba(23,43,39,0.05)]';

export default function KemasanLabelPage() {
  // Peran diambil dari akun yang sedang login
  const { data: user } = useSessionQuery();
  const role: UserRole = user?.peran ?? 'PEMBINA';
  const [items, setItems] = useState<StockItem[]>([]);
  const [batches, setBatches] = useState<BatchReconciliation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [urutan, setUrutan] = useState<Urutan>('terbaru');
  const [rentang, setRentang] = useState('semua'); // 'semua' atau jumlah hari
  const [filterTerbuka, setFilterTerbuka] = useState(false);
  const [visibleCount, setVisibleCount] = useState(BARIS_AWAL);
  const [riwayatItem, setRiwayatItem] = useState<StockItem | null>(null);
  const [drawer, setDrawer] = useState<DrawerMode>(null);

  // Form states
  const [selectedKode, setSelectedKode] = useState('');
  const [tanggal, setTanggal] = useState(hariIni);
  const [jumlah, setJumlah] = useState('');
  const [catatan, setCatatan] = useState('');

  // Master form
  const [masterJenis, setMasterJenis] = useState<ItemType>('kemasan');
  const [masterJumlah, setMasterJumlah] = useState('');
  const [masterNama, setMasterNama] = useState('');
  const [masterUkuran, setMasterUkuran] = useState('');
  const [masterMin, setMasterMin] = useState('100');

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const { konfirmasi, dialogKonfirmasi } = useKonfirmasi();
  // Ref mengunci seketika (sebelum render ulang), state untuk tampilan tombol
  const kunci = useRef(false);
  const [menyimpan, setMenyimpan] = useState(false);

  async function denganKunci(aksi: () => Promise<void>) {
    if (kunci.current) return;
    kunci.current = true;
    setMenyimpan(true);
    try {
      await aksi();
    } finally {
      kunci.current = false;
      setMenyimpan(false);
    }
  }

  // Selama menyimpan, pop up tidak bisa ditutup
  function tutupDrawer() {
    if (!kunci.current) setDrawer(null);
  }

  useEffect(() => {
    if (!drawer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') tutupDrawer();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawer]);

  const canInputMasuk = role === 'ADMIN' || role === 'PENGURUS' || role === 'OPERATOR';
  const canAdjust = role === 'ADMIN' || role === 'PENGURUS';
  const canManageMaster = role === 'ADMIN';

  // Habis dan menipis sama-sama perlu dicek, yang habis ditaruh paling atas
  const lowItems = items
    .filter((i) => i.sisa <= 0 || i.sisa <= i.stok_minimum + 10)
    .sort((a, b) => Number(b.sisa <= 0) - Number(a.sisa <= 0));
  const diffBatches = batches.filter((b) => b.selisih !== 0);
  const hasAlerts = lowItems.length > 0 || diffBatches.length > 0;

  // Ambil data terbaru dari database
  async function muatData() {
    setLoading(true);
    setLoadError(null);
    try {
      const [stok, rekonsiliasi] = await Promise.all([
        ambilData<StockItem[]>('/stock'),
        ambilData<BatchReconciliation[]>('/reconciliation'),
      ]);
      setItems(stok);
      setBatches(rekonsiliasi);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : 'Gagal mengambil data kemasan dan label dari server.',
      );
    } finally {
      setLoading(false);
    }
  }

  // Jalankan sekali saat halaman dibuka
  useEffect(() => {
    muatData();
  }, []);

  function tampilkanError(error: unknown) {
    setToast({ type: 'err', text: (error as Error).message });
  }

  // Dipakai oleh ketiga form: kirim, tutup drawer, lalu muat ulang data
  async function simpan(path: string, data: object, pesanSukses: string) {
    try {
      await kirimData(path, data);
      setDrawer(null);
      setToast({ type: 'ok', text: pesanSukses });
      await muatData();
      return true;
    } catch (error) {
      tampilkanError(error);
      return false;
    }
  }

  // Jenis item yang sedang dipilih di form
  const jenisTerpilih = items.find((i) => i.kode === selectedKode)?.jenis;

  // Perkiraan sisa setelah hitung ulang, tidak boleh negatif (R-02)
  const sisaTerpilih = items.find((i) => i.kode === selectedKode)?.sisa ?? 0;
  const sisaBaru = sisaTerpilih + (Number(jumlah) || 0);
  const jadiMinus = drawer === 'opname' && sisaBaru < 0;

  const filteredItems = items.filter((item) => {
    const matchSearch =
      item.nama.toLowerCase().includes(search.toLowerCase()) ||
      item.kode.toLowerCase().includes(search.toLowerCase());
    if (!matchSearch) return false;
    if (rentang !== 'semua') {
      // Hari ini dihitung sebagai hari pertama
      const batas = new Date();
      batas.setHours(0, 0, 0, 0);
      batas.setDate(batas.getDate() - (Number(rentang) - 1));
      if (waktuUbah(item) < batas.getTime()) return false;
    }
    if (filter === 'kemasan') return item.jenis === 'kemasan';
    if (filter === 'label') return item.jenis === 'label';
    if (filter === 'low') {
      return item.sisa <= 0 || item.sisa <= item.stok_minimum + 10;
    }
    return true;
  });

  const urutanItems = [...filteredItems].sort((a, b) => {
    if (urutan === 'nama') return a.nama.localeCompare(b.nama, 'id');
    if (urutan === 'nama-za') return b.nama.localeCompare(a.nama, 'id');
    if (urutan === 'sedikit') return a.sisa - b.sisa;
    if (urutan === 'terlama') return waktuUbah(a) - waktuUbah(b);
    return waktuUbah(b) - waktuUbah(a);
  });

  useEffect(() => {
    setVisibleCount(BARIS_AWAL);
  }, [search, filter, urutan, rentang]);

  const itemsTampil = urutanItems.slice(0, visibleCount);

  function openDrawer(mode: DrawerMode, kode?: string) {
    setSelectedKode(kode ?? items[0]?.kode ?? '');
    setTanggal(hariIni());
    setJumlah('');
    setCatatan('');
    setToast(null);
    setDrawer(mode);
  }

  const namaTerpilih = items.find((i) => i.kode === selectedKode)?.nama ?? selectedKode;

  async function handleMasukSubmit(e: React.FormEvent) {
    e.preventDefault();
    const qty = Number(jumlah);
    if (!qty || qty <= 0) {
      setToast({ type: 'err', text: 'Jumlah masuk harus lebih dari 0.' });
      return;
    }
    if (kunci.current) return;
    const setuju = await konfirmasi({
      judul: 'Simpan stok masuk?',
      rincian: [
        ['Barang', namaTerpilih],
        ['Tanggal', tanggal],
        ['Jumlah masuk', `${qty} pcs`],
      ],
    });
    if (!setuju) return;
    await denganKunci(async () => {
      await simpan(
        '/receipts',
        { jenis: jenisTerpilih, kode: selectedKode, tanggal, jumlah: qty, catatan },
        `Stok masuk +${qty} pcs berhasil dicatat.`,
      );
    });
  }

  async function handleOpnameSubmit(e: React.FormEvent) {
    e.preventDefault();
    const delta = Number(jumlah);
    if (!delta || Number.isNaN(delta)) {
      setToast({ type: 'err', text: 'Masukkan selisih hitung ulang (mis. -5 atau 10).' });
      return;
    }
    if (!catatan.trim()) {
      setToast({ type: 'err', text: 'Alasan penyesuaian wajib diisi (Aturan R-10).' });
      return;
    }
    // API tetap memeriksa ulang aturan R-02
    if (jadiMinus) return;
    if (kunci.current) return;
    const setuju = await konfirmasi({
      judul: 'Simpan hasil hitung ulang?',
      rincian: [
        ['Barang', namaTerpilih],
        ['Selisih', `${delta > 0 ? '+' : ''}${delta} pcs`],
        ['Sisa setelah disimpan', `${sisaBaru} pcs`],
        ['Alasan', catatan.trim()],
      ],
    });
    if (!setuju) return;
    await denganKunci(async () => {
      await simpan(
        '/adjustments',
        { jenis: jenisTerpilih, kode: selectedKode, tanggal, selisih: delta, alasan: catatan },
        'Hasil hitung ulang berhasil disimpan.',
      );
    });
  }

  // Kode otomatis: KMS-01, KMS-02, ... atau LBL-01, LBL-02, ...
  function buatKode(jenis: ItemType) {
    const awalan = jenis === 'kemasan' ? 'KMS' : 'LBL';
    const nomor = items
      .filter((i) => i.jenis === jenis)
      .map((i) => Number(i.kode.split('-')[1]) || 0);
    return `${awalan}-${String(Math.max(0, ...nomor) + 1).padStart(2, '0')}`;
  }

  async function handleMasterSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nama = masterNama.trim();
    if (!nama) {
      setToast({ type: 'err', text: 'Nama barang wajib diisi.' });
      return;
    }
    const jumlahAwal = Number(masterJumlah) || 0;
    if (jumlahAwal < 0) {
      setToast({ type: 'err', text: 'Jumlah sekarang tidak boleh kurang dari 0.' });
      return;
    }

    if (kunci.current) return;
    const setuju = await konfirmasi({
      judul: 'Simpan barang baru?',
      rincian: [
        ['Jenis', masterJenis === 'kemasan' ? 'Kemasan' : 'Label'],
        ['Nama', nama],
        ['Jumlah sekarang', `${jumlahAwal} pcs`],
        ['Stok minimum', `${Math.max(0, Number(masterMin) || 0)} pcs`],
      ],
    });
    if (!setuju) return;

    const kode = buatKode(masterJenis);
    const stok_minimum = Math.max(0, Number(masterMin) || 0);
    const data =
      masterJenis === 'kemasan'
        ? { kode_kemasan: kode, nama_ukuran: nama, stok_minimum }
        : { kode_label: kode, nama_varian: nama, ukuran: masterUkuran, stok_minimum };

    await denganKunci(async () => {
      let terdaftar = false;
      try {
        // 1. Daftarkan barangnya
        const baru = await kirimData<{
          kode_kemasan?: string;
          kode_label?: string;
        }>(`/master/${masterJenis}`, data);
        terdaftar = true;
        // 2. Kalau sudah punya stok, catat sebagai stok masuk pertama
        if (jumlahAwal > 0) {
          await kirimData('/receipts', {
            jenis: masterJenis,
            // Pakai kode dari server, bisa berbeda dari usulan di atas
            kode: baru.kode_kemasan ?? baru.kode_label,
            tanggal: hariIni(),
            jumlah: jumlahAwal,
            catatan: 'Stok awal',
          });
        }
        setToast({ type: 'ok', text: `${nama} sudah ditambahkan.` });
      } catch (error) {
        if (!terdaftar) {
          tampilkanError(error);
          return;
        }
        // Barang sudah ada di server: form ditutup supaya tidak tersimpan dua kali
        setToast({
          type: 'err',
          text: `${nama} sudah ditambahkan, tetapi stok awal gagal disimpan (${(error as Error).message}). Isi lewat tombol + Stok Masuk.`,
        });
      }
      setDrawer(null);
      setMasterNama('');
      setMasterUkuran('');
      setMasterJumlah('');
      await muatData();
    });
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-6 text-[#172B27]">
          <h1 className="text-3xl font-bold tracking-tight">Kemasan &amp; Label</h1>

          {toast && (
            <div
              role={toast.type === 'err' ? 'alert' : 'status'}
              className={`px-4 py-3 rounded-xl text-base font-medium flex items-center justify-between border ${
                toast.type === 'ok'
                  ? 'bg-[#E8F5F0] text-[#075B46] border-[#07966D]/30'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              <span>{toast.text}</span>
              <button onClick={() => setToast(null)} className="underline ml-4">
                Tutup
              </button>
            </div>
          )}

          {loadError && items.length > 0 && (
            <div
              role="alert"
              className="px-4 py-3 rounded-xl text-base flex flex-wrap items-center justify-between gap-3 border border-red-200 bg-red-50 text-red-800"
            >
              <span>Gagal memperbarui data: {loadError}</span>
              <button
                type="button"
                onClick={() => void muatData()}
                className="px-4 py-1.5 rounded-lg border border-red-300 bg-white font-semibold hover:bg-red-50"
              >
                Coba lagi
              </button>
            </div>
          )}

          {/* BLOK "PERLU DICEK" (Disembunyikan jika tidak ada masalah) */}
          {hasAlerts && (
            <section
              aria-label="Perlu dicek"
              className={`bg-[#FEF7E2] rounded-2xl border border-[#F5BD28] p-5 ${CARD_SHADOW}`}
            >
              <h2 className="text-lg font-bold text-[#172B27] mb-3">Perlu dicek</h2>
              <div className="divide-y divide-[#F5BD28]/40">
                {lowItems.map((item) => {
                  const sisa = item.sisa;
                  return (
                    <div
                      key={item.kode}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        sisa <= 0 ? 'my-1 p-3 rounded-xl bg-red-50 border border-red-300' : 'py-3 first:pt-0 last:pb-0'
                      }`}
                    >
                      <div className={`text-base ${sisa <= 0 ? 'text-red-700' : 'text-[#172B27]'}`}>
                        <strong>{item.nama}</strong> stok {sisa <= 0 ? 'habis' : 'menipis'} (sisa{' '}
                        <strong className="tabular-nums">{sisa}</strong> {item.satuan}, minimum{' '}
                        <span className="tabular-nums">{item.stok_minimum}</span> {item.satuan}).
                      </div>
                      {canInputMasuk && (
                        <button
                          type="button"
                          onClick={() => openDrawer('masuk', item.kode)}
                          className="px-4 py-2 rounded-xl bg-[#075B46] text-white text-base font-semibold hover:bg-[#07966D] transition-colors shrink-0 self-start sm:self-auto"
                        >
                          + Stok
                        </button>
                      )}
                    </div>
                  );
                })}

                {diffBatches.map((b) => {
                  const diff = b.selisih;
                  return (
                    <div
                      key={b.kode_batch}
                      className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="text-base text-[#172B27]">
                        Batch <strong className="font-mono">{b.kode_batch}</strong> ({b.produk})
                        selisih label vs kemasan: kemasan{' '}
                        <strong className="tabular-nums">{b.kemasan_terisi}</strong>, label{' '}
                        <strong className="tabular-nums">{b.label_terpakai}</strong> (selisih{' '}
                        <strong className="tabular-nums">{diff}</strong>).
                      </div>
                      <a
                        href={`/batches/${encodeURIComponent(b.kode_batch)}`}
                        className="px-4 py-2 rounded-xl bg-white border border-[#172B27]/25 text-[#172B27] text-base font-semibold hover:bg-[#F5F7F5] transition-colors shrink-0 self-start sm:self-auto"
                      >
                        Lihat Batch
                      </a>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* FILTER & AKSI + TABEL LANGSUNG DI BAWAHNYA */}
          <section aria-label="Daftar Material" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2" role="tablist">
                {(
                  [
                    { key: 'all', label: 'Semua' },
                    { key: 'kemasan', label: 'Kemasan' },
                    { key: 'label', label: 'Label' },
                    { key: 'low', label: 'Stok Menipis' },
                  ] as { key: FilterType; label: string }[]
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setFilter(t.key)}
                    className={`px-4 py-2 rounded-xl text-base border shadow-sm transition-colors ${
                      filter === t.key
                        ? 'font-semibold bg-[#075B46] border-[#075B46] text-white'
                        : 'font-medium bg-white border-[#E1E8E4] text-[#556B65] hover:text-[#172B27] hover:bg-[#F5F7F5]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <svg
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#556B65] pointer-events-none"
                    width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="M20 20l-4-4" />
                  </svg>
                <input
                  type="search"
                  placeholder="Cari material..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-11 pr-4 py-2 text-base rounded-xl border border-[#E1E8E4] bg-white text-[#172B27] placeholder:text-[#556B65] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#07966D]"
                />
                </div>
                <div className="relative">
                  {/* Tombol ikon filter. Berwarna hijau kalau pilihannya bukan bawaan */}
                  <button
                    type="button"
                    aria-label="Filter dan urutan"
                    title="Filter dan urutan"
                    aria-expanded={filterTerbuka}
                    onClick={() => setFilterTerbuka(!filterTerbuka)}
                    className={`w-11 h-11 flex items-center justify-center rounded-xl border shadow-sm ${
                      urutan !== 'terbaru' || rentang !== 'semua'
                        ? 'bg-[#075B46] border-[#075B46] text-white'
                        : 'bg-white border-[#E1E8E4] text-[#172B27]'
                    }`}
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                      <path d="M4 6h16M7 12h10M10 18h4" />
                    </svg>
                  </button>

                  {/* Lapisan bening: klik di luar panel untuk menutup filter */}
                  {filterTerbuka && (
                    <div
                      className="fixed inset-0 z-[15]"
                      aria-hidden="true"
                      onClick={() => setFilterTerbuka(false)}
                    />
                  )}

                  {filterTerbuka && (
                    <div className={`absolute left-0 sm:left-auto sm:right-0 mt-2 z-20 w-72 bg-white rounded-xl border border-[#E1E8E4] p-4 space-y-4 ${CARD_SHADOW}`}>
                      <label className="block text-base font-semibold">
                        Urutan
                        <select
                          value={urutan}
                          onChange={(e) => setUrutan(e.target.value as Urutan)}
                          className="mt-1 w-full px-3 py-2 font-normal rounded-lg border border-[#E1E8E4]"
                        >
                          <option value="terbaru">Terbaru diubah</option>
                          <option value="terlama">Terlama diubah</option>
                          <option value="sedikit">Sisa paling sedikit</option>
                          <option value="nama">Nama A–Z</option>
                          <option value="nama-za">Nama Z–A</option>
                        </select>
                      </label>
                      <label className="block text-base font-semibold">
                        Waktu diubah
                        <select
                          value={rentang}
                          onChange={(e) => setRentang(e.target.value)}
                          className="mt-1 w-full px-3 py-2 font-normal rounded-lg border border-[#E1E8E4]"
                        >
                          <option value="semua">Kapan saja</option>
                          <option value="1">Hari ini</option>
                          <option value="7">7 hari terakhir</option>
                          <option value="30">30 hari terakhir</option>
                        </select>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setUrutan('terbaru');
                          setRentang('semua');
                        }}
                        className="w-full py-2 rounded-lg border border-[#075B46] text-[#075B46] text-base font-semibold hover:bg-gray-100 transition-colors cursor-pointer"
                      >
                        Reset filter
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterTerbuka(false)}
                        className="w-full py-2 rounded-lg border border-[#075B46] text-[#075B46] text-base font-semibold hover:bg-[#07966D] hover:border-[#07966D] hover:text-white transition-colors cursor-pointer"
                       >
                        Selesai
                      </button>
                    </div>
                  )}
                </div>
                {canManageMaster && (
                  <button
                    type="button"
                    onClick={() => openDrawer('master')}
                    className="px-4 py-2 rounded-xl bg-[#075B46] text-white text-base font-semibold hover:bg-[#07966D] shadow-sm transition-colors"
                  >
                    + Tambah Barang Baru
                  </button>
                )}
              </div>
            </div>

            <div
              className={`bg-white rounded-2xl border border-[#E1E8E4] ${CARD_SHADOW} overflow-hidden`}
            >
              {/* Mobile card list matching Bahan Baku */}
              {itemsTampil.length > 0 && (
                <div className="divide-y divide-[#E1E8E4] md:hidden">
                  {itemsTampil.map((item) => {
                    const sisa = item.sisa;
                    const isHabis = sisa <= 0;
                    const isLow = sisa <= item.stok_minimum + 10;
                    const status = isHabis
                      ? 'Habis'
                      : isLow
                        ? 'Stok menipis'
                        : 'Aman';
                    return (
                      <article
                        key={item.kode}
                        className="flex flex-col gap-3 p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div
                              className={`text-lg font-semibold break-words ${
                                item.jenis === 'kemasan'
                                  ? 'text-[#172B27]'
                                  : 'text-[#075B46]'
                              }`}
                            >
                              {item.nama}
                            </div>
                            <span
                              className={`text-sm font-semibold ${
                                item.jenis === 'kemasan'
                                  ? 'text-[#556B65]'
                                  : 'text-[#075B46]'
                              }`}
                            >
                              {item.jenis === 'kemasan' ? 'Kemasan' : 'Label'} ·{' '}
                              {item.kode}
                            </span>
                          </div>
                          <div className="shrink-0 text-right">
                            <div
                              className={`text-xl font-bold tabular-nums whitespace-nowrap ${
                                isHabis ? 'text-red-600' : 'text-[#172B27]'
                              }`}
                            >
                              {sisa} {item.satuan}
                            </div>
                            <div className="mt-1">
                              <StatusBadge status={status} />
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[#F5F7F5] px-3 py-2 text-sm tabular-nums text-[#556B65]">
                          <span>
                            Masuk{' '}
                            <strong className="font-semibold text-[#172B27]">
                              {item.masuk} {item.satuan}
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Terpakai{' '}
                            <strong className="font-semibold text-[#172B27]">
                              {item.terpakai} {item.satuan}
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Rusak{' '}
                            <strong className="font-semibold text-[#172B27]">
                              {item.rusak} {item.satuan}
                            </strong>
                          </span>
                        </div>

                        <div className="flex flex-col gap-2 pt-0.5">
                          {canInputMasuk && (
                            <button
                              type="button"
                              onClick={() => openDrawer('masuk', item.kode)}
                              className="min-h-[44px] w-full cursor-pointer rounded-xl bg-[#075B46] px-4 py-2 text-base font-semibold text-white transition-colors hover:bg-[#07966D]"
                            >
                              + Stok Masuk
                            </button>
                          )}
                          <div
                            className={
                              canAdjust ? 'grid grid-cols-2 gap-2' : 'flex'
                            }
                          >
                            {canAdjust && (
                              <button
                                type="button"
                                onClick={() => openDrawer('opname', item.kode)}
                                className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[#172B27]/25 bg-white px-3 py-2 text-sm font-semibold text-[#172B27] transition-colors hover:bg-[#F5F7F5]"
                              >
                                Hitung Ulang
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setRiwayatItem(item)}
                              className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[#075B46]/30 bg-[#F5F7F5] px-3 py-2 text-sm font-semibold text-[#075B46] transition-colors hover:bg-white"
                            >
                              Riwayat
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              <div className="hidden overflow-auto md:block">
                <table className="w-full min-w-[1000px] border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr className="border-b border-[#E1E8E4] text-sm font-bold uppercase tracking-wider text-[#556B65] bg-[#F5F7F5]">
                      <th className="py-4 px-2 xl:px-4 text-center">Material</th>
                      <th className="py-4 px-2 xl:px-4 text-center">Masuk</th>
                      <th className="py-4 px-2 xl:px-4 text-center">Terpakai</th>
                      <th className="py-4 px-2 xl:px-4 text-center">Rusak</th>
                      <th className="py-4 px-2 xl:px-4 text-center">Sisa</th>
                      <th className="py-4 px-2 xl:px-4 text-center">Minimum</th>
                      <th className="py-4 px-2 xl:px-4 text-center">Status</th>
                      <th className="py-4 px-2 xl:px-4 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E8E4] text-base">
                    {itemsTampil.map((item) => {
                      const sisa = item.sisa;
                      const isHabis = sisa <= 0;
                      const isLow = sisa <= item.stok_minimum + 10;
                      return (
                        <tr
                          key={item.kode}
                          className="hover:bg-gray-100 transition-colors"
                        >
                          <td className="py-5 px-2 xl:px-4 text-center">
                            <div
                              className={`font-semibold ${
                                item.jenis === 'kemasan' ? 'text-[#172B27]' : 'text-[#075B46]'
                              }`}
                            >
                              {item.nama}
                            </div>
                            <span
                              className={`text-sm font-semibold ${
                                item.jenis === 'kemasan' ? 'text-[#556B65]' : 'text-[#075B46]'
                              }`}
                            >
                              {item.jenis === 'kemasan' ? 'Kemasan' : 'Label'} · {item.kode}
                            </span>
                          </td>
                          <td className="py-5 px-2 xl:px-4 text-center tabular-nums text-[#172B27] whitespace-nowrap">
                            {item.masuk}
                          </td>
                          <td className="py-5 px-2 xl:px-4 text-center tabular-nums text-[#172B27] whitespace-nowrap">
                            {item.terpakai}
                          </td>
                          <td className="py-5 px-2 xl:px-4 text-center tabular-nums text-[#556B65] whitespace-nowrap">
                            {item.rusak}
                          </td>
                          <td
                            className={`py-5 px-2 xl:px-4 text-center tabular-nums font-bold whitespace-nowrap ${
                              isHabis ? 'text-red-600' : 'text-[#172B27]'
                            }`}
                          >
                            {sisa} {item.satuan}
                          </td>
                          <td className="py-5 px-2 xl:px-4 text-center tabular-nums text-[#556B65] whitespace-nowrap">
                            {item.stok_minimum} {item.satuan}
                          </td>
                          <td className="py-5 px-2 xl:px-4 text-center whitespace-nowrap">
                            <StatusBadge
                              status={
                                isHabis
                                  ? 'Habis'
                                  : isLow
                                    ? 'Stok menipis'
                                    : 'Aman'
                              }
                            />
                          </td>
                          <td className="py-5 px-2 text-center">
                            <div className="flex flex-wrap items-center justify-center gap-2">
                              {canInputMasuk && (
                                <button
                                  type="button"
                                  onClick={() => openDrawer('masuk', item.kode)}
                                  className="cursor-pointer whitespace-nowrap rounded-lg bg-[#075B46] px-3.5 py-2 text-base font-semibold text-white transition-colors hover:bg-[#07966D]"
                                >
                                  + Stok Masuk
                                </button>
                              )}
                              {canAdjust && (
                                <button
                                  type="button"
                                  onClick={() => openDrawer('opname', item.kode)}
                                  className="cursor-pointer whitespace-nowrap rounded-lg border border-[#172B27]/25 bg-white px-3.5 py-2 text-base font-semibold text-[#172B27] transition-colors hover:bg-[#F5F7F5]"
                                >
                                  Hitung Ulang
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setRiwayatItem(item)}
                                className="cursor-pointer whitespace-nowrap rounded-lg border border-[#075B46]/30 bg-[#F5F7F5] px-3.5 py-2 text-base font-semibold text-[#075B46] transition-colors hover:bg-white"
                              >
                                Riwayat
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {items.length > 0 && filteredItems.length === 0 && (
                <div className="py-8 px-6 text-center">
                  <p className="text-base">Tidak ada barang yang cocok.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setFilter('all');
                      setRentang('semua');
                    }}
                    className="mt-3 px-4 py-2 rounded-xl border border-[#075B46] text-[#075B46] text-base font-semibold"
                  >
                    Tampilkan semua barang
                  </button>
                </div>
              )}
              <ShowMoreControl
                shownCount={itemsTampil.length}
                totalCount={filteredItems.length}
                pageSize={BARIS_AWAL}
                itemLabel="barang"
                onShowMore={() => setVisibleCount((prev) => prev + BARIS_AWAL)}
                onShowLess={() => setVisibleCount(BARIS_AWAL)}
              />
              {loading && items.length === 0 ? (
                <div className="py-12 px-6 text-center text-base text-[#556B65]">
                  Memuat data kemasan &amp; label...
                </div>
              ) : loadError && items.length === 0 ? (
                <div role="alert" className="py-10 px-6 text-center bg-red-50/70">
                  <p className="text-lg font-semibold text-red-800">
                    Gagal memuat data kemasan &amp; label
                  </p>
                  <p className="mt-1 text-base text-red-700">{loadError}</p>
                  <button
                    type="button"
                    onClick={() => void muatData()}
                    className="mt-4 px-5 py-2.5 rounded-xl border border-red-300 bg-white text-red-800 text-base font-semibold hover:bg-red-50"
                  >
                    Coba lagi
                  </button>
                </div>
              ) : items.length === 0 ? (
                <div className="py-12 px-6 text-center">
                  <p className="text-lg font-semibold">Belum ada barang</p>
                  {canManageMaster ? (
                    <button
                      type="button"
                      onClick={() => openDrawer('master')}
                      className="mt-4 px-6 py-3 rounded-xl bg-[#075B46] text-white text-base font-semibold"
                    >
                      + Tambah Barang Baru
                    </button>
                  ) : (
                    <p className="mt-2 text-base text-[#556B65]">Minta Admin menambahkan barang.</p>
                  )}
                </div>
              ) : null}
            </div>
          </section>

      {/* POP UP FORM */}
      {drawer && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#191C1A]/50 p-4 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) tutupDrawer();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="judul-form-barang"
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl"
          >
            <div className="px-6 py-4 border-b border-[#E1E8E4] flex items-center justify-between">
              <h2 id="judul-form-barang" className="text-lg font-bold text-[#172B27]">
                {drawer === 'masuk' && 'Catat Stok Masuk'}
                {drawer === 'opname' && 'Hitung Ulang Stok'}
                {drawer === 'master' && 'Tambah Barang Baru'}
              </h2>
              <button
                type="button"
                onClick={tutupDrawer}
                disabled={menyimpan}
                aria-label="Tutup dialog"
                className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E6E3] bg-white text-[#191C1A] hover:bg-[#F3F4F0]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto">
              {/* Pesan gagal ditampilkan di dalam pop up supaya tidak tertutup */}
              {toast?.type === 'err' && (
                <p role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-base font-medium text-red-700">
                  {toast.text}
                </p>
              )}
              {drawer === 'masuk' && (
                <form onSubmit={handleMasukSubmit} className="space-y-4">
                  <div className="text-lg font-bold">
                    {items.find((i) => i.kode === selectedKode)?.nama}
                  </div>
                  <div>
                    <label htmlFor="masuk-tanggal" className="block text-base font-medium text-[#556B65] mb-1">
                      Tanggal
                    </label>
                    <input
                      id="masuk-tanggal"
                      type="date"
                      value={tanggal}
                      onChange={(e) => setTanggal(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base"
                    />
                  </div>
                  <div>
                    <label htmlFor="masuk-jumlah" className="block text-base font-medium text-[#556B65] mb-1">
                      Jumlah Masuk (pcs)
                    </label>
                    <input
                      id="masuk-jumlah"
                      type="text"
                      inputMode="numeric"
                      placeholder="200"
                      value={jumlah}
                      onChange={(e) => /^\d*$/.test(e.target.value) && setJumlah(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="masuk-catatan" className="block text-base font-medium text-[#556B65] mb-1">
                      Catatan
                    </label>
                    <input
                      id="masuk-catatan"
                      type="text"
                      placeholder="Supplier / keterangan"
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={menyimpan}
                    className="w-full bg-[#07966D] hover:bg-[#075B46] text-white text-base font-semibold py-3 rounded-xl transition-colors disabled:opacity-50"
                  >
                    {menyimpan ? 'Menyimpan...' : 'Simpan Stok Masuk'}
                  </button>
                </form>
              )}

              {drawer === 'opname' && (
                <form onSubmit={handleOpnameSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="opname-barang" className="block text-base font-medium text-[#556B65] mb-1">
                      Item Kemasan / Label
                    </label>
                    <select
                      id="opname-barang"
                      value={selectedKode}
                      onChange={(e) => setSelectedKode(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base"
                    >
                      {items.map((i) => (
                        <option key={i.kode} value={i.kode}>
                          {i.kode} — {i.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="opname-selisih" className="block text-base font-medium text-[#556B65] mb-1">
                      Selisih (+/- pcs)
                    </label>
                    <input
                      id="opname-selisih"
                      type="text"
                      inputMode="text"
                      placeholder="-5 atau 10"
                      value={jumlah}
                      onChange={(e) => /^-?\d*$/.test(e.target.value) && setJumlah(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base tabular-nums"
                    />
                  </div>
                  {jadiMinus ? (
                    <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-base font-medium text-red-700">
                      Stok tidak boleh negatif. Sisa sekarang {sisaTerpilih} pcs, jadi paling banyak
                      bisa dikurangi {Math.max(0, sisaTerpilih)} pcs.
                    </p>
                  ) : (
                    <p className="text-sm text-[#556B65]">
                      Sisa sekarang {sisaTerpilih} pcs, setelah disimpan {sisaBaru} pcs.
                    </p>
                  )}
                  <div>
                    <label htmlFor="opname-alasan" className="block text-base font-medium text-[#556B65] mb-1">
                      Alasan Penyesuaian (Wajib)
                    </label>
                    <input
                      id="opname-alasan"
                      type="text"
                      placeholder="Hasil hitung ulang fisik"
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={jadiMinus || menyimpan}
                    className="w-full bg-[#075B46] hover:bg-[#07966D] disabled:opacity-50 disabled:cursor-not-allowed text-white text-base font-semibold py-3 rounded-xl transition-colors"
                  >
                    {menyimpan ? 'Menyimpan...' : 'Simpan Hitung Ulang'}
                  </button>
                </form>
              )}

              {drawer === 'master' && (
                <form onSubmit={handleMasterSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    {(['kemasan', 'label'] as ItemType[]).map((jenis) => (
                      <button
                        key={jenis}
                        type="button"
                        aria-pressed={masterJenis === jenis}
                        onClick={() => setMasterJenis(jenis)}
                        className={`py-3 rounded-xl border text-base font-semibold ${
                          masterJenis === jenis
                            ? 'bg-[#075B46] border-[#075B46] text-white'
                            : 'bg-white border-[#E1E8E4] text-[#172B27]'
                        }`}
                      >
                        {jenis === 'kemasan' ? 'Kemasan' : 'Label'}
                      </button>
                    ))}
                  </div>
                  <div>
                    <label htmlFor="barang-nama" className="block text-base font-medium text-[#556B65] mb-1">
                      Nama Barang
                    </label>
                    <input
                      id="barang-nama"
                      type="text"
                      placeholder="Standing pouch 100 g"
                      value={masterNama}
                      onChange={(e) => setMasterNama(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base"
                    />
                  </div>
                  {masterJenis === 'label' && (
                    <div>
                      <label htmlFor="barang-ukuran" className="block text-base font-medium text-[#556B65] mb-1">
                        Ukuran
                      </label>
                      <input
                        id="barang-ukuran"
                        type="text"
                        placeholder="7 x 10 cm"
                        value={masterUkuran}
                        onChange={(e) => setMasterUkuran(e.target.value)}
                        className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base"
                      />
                    </div>
                  )}
                  <div>
                    <label htmlFor="barang-jumlah" className="block text-base font-medium text-[#556B65] mb-1">
                      Jumlah sekarang (boleh kosong)
                    </label>
                    <input
                      id="barang-jumlah"
                      type="text"
                      inputMode="numeric"
                      value={masterJumlah}
                      onChange={(e) => /^\d*$/.test(e.target.value) && setMasterJumlah(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="barang-minimum" className="block text-base font-medium text-[#556B65] mb-1">
                      Stok minimum (pcs)
                    </label>
                    <input
                      id="barang-minimum"
                      type="text"
                      inputMode="numeric"
                      value={masterMin}
                      onChange={(e) => /^\d*$/.test(e.target.value) && setMasterMin(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base tabular-nums"
                    />
                    <p className="mt-1 text-sm text-[#556B65]">
                      Stok menjadi “Stok menipis” sampai 10 unit di atas batas minimum.
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={menyimpan}
                    className="w-full bg-[#07966D] hover:bg-[#075B46] text-white text-base font-semibold py-3 rounded-xl transition-colors disabled:opacity-50"
                  >
                    {menyimpan ? 'Menyimpan...' : 'Simpan Barang'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {dialogKonfirmasi}

      {riwayatItem && (
        <Riwayat
          item={riwayatItem}
          role={role}
          onClose={() => setRiwayatItem(null)}
          onChanged={(pesan) => {
            setRiwayatItem(null);
            setToast({ type: 'ok', text: pesan });
            muatData();
          }}
        />
      )}
      </div>
    </AppShell>
  );
}