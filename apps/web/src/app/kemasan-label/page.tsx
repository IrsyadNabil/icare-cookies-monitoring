'use client';

import { namaTanpaBerat } from '@cookies/shared';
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
  const [masterBerat, setMasterBerat] = useState('');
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
    if (kunci.current) return;
    setDrawer(null);
    // Pesan error milik form ikut hilang saat form ditutup
    setToast((lama) => (lama?.type === 'err' ? null : lama));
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
    .filter((i) => i.sisa <= 0 || i.sisa < i.stok_minimum)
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

  // Sync search input when navigated from AppShell global search (?search=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const initial = new URLSearchParams(window.location.search)
      .get('search')
      ?.trim();
    if (initial) {
      setSearch(initial);
      setFilter('all');
      setRentang('semua');
      window.history.replaceState({}, '', '/kemasan-label');
    }
  }, []);

  useEffect(() => {
    const handleGlobalSearch = (event: Event) => {
      const detail = (event as CustomEvent<{ search?: string }>).detail;
      if (detail?.search) {
        setSearch(detail.search);
        setFilter('all');
        setRentang('semua');
      }
    };
    window.addEventListener('icare:kemasan-label-search', handleGlobalSearch);
    return () =>
      window.removeEventListener(
        'icare:kemasan-label-search',
        handleGlobalSearch,
      );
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
      return item.sisa <= 0 || item.sisa < item.stok_minimum;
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
    // Form barang baru selalu mulai dari kosong
    setMasterJenis('kemasan');
    setMasterNama('');
    setMasterBerat('');
    setMasterUkuran('');
    setMasterJumlah('');
    setMasterMin('100');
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
    let nama = masterNama.trim();
    if (masterJenis === 'kemasan') {
      const berat = Number(masterBerat);
      if (!(berat > 0)) {
        setToast({ type: 'err', text: 'Berat kemasan (gram) wajib diisi.' });
        return;
      }
      nama = `${namaTanpaBerat(nama)} ${berat} g`.trim();
    }
    if (!masterNama.trim()) {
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
      <div className="flex flex-col gap-6 text-zinc-900">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              Kemasan &amp; Label
            </h1>
            <p className="mt-1 text-sm text-zinc-500 sm:text-base">
              Kelola stok kemasan berbagai ukuran, label produk, dan pemakaian produksi.
            </p>
          </div>

          {toast && (
            <div
              role={toast.type === 'err' ? 'alert' : 'status'}
              className={`flex items-center justify-between rounded-2xl border px-5 py-3.5 text-sm font-medium sm:text-base ${
                toast.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="ml-4 cursor-pointer rounded-full px-3 py-1 text-sm font-semibold hover:bg-black/5"
              >
                Tutup
              </button>
            </div>
          )}

          {loadError && items.length > 0 && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-sm text-rose-900 sm:text-base"
            >
              <span>Gagal memperbarui data: {loadError}</span>
              <button
                type="button"
                onClick={() => void muatData()}
                className="inline-flex min-h-[40px] cursor-pointer items-center rounded-full border border-rose-300 bg-white px-4 text-sm font-semibold text-rose-800 transition hover:bg-rose-100"
              >
                Coba lagi
              </button>
            </div>
          )}

          {/* BLOK "PERLU DICEK" (Disembunyikan jika tidak ada masalah) */}
          {hasAlerts && (
            <section
              aria-label="Perlu dicek"
              className="rounded-3xl border border-amber-200 bg-amber-50 p-5"
            >
              <h2 className="mb-3 text-lg font-bold text-zinc-900">Perlu dicek</h2>
              <div className="divide-y divide-amber-200/70">
                {lowItems.map((item) => {
                  const sisa = item.sisa;
                  return (
                    <div
                      key={item.kode}
                      className={`flex flex-col justify-between gap-3 sm:flex-row sm:items-center ${
                        sisa <= 0 ? 'my-1 rounded-2xl border border-rose-200 bg-rose-50 p-3.5' : 'py-3 first:pt-0 last:pb-0'
                      }`}
                    >
                      <div className={`text-sm sm:text-base ${sisa <= 0 ? 'text-rose-800' : 'text-zinc-900'}`}>
                        <strong>{item.nama}</strong> stok {sisa <= 0 ? 'habis' : 'menipis'} (sisa{' '}
                        <strong className="tabular-nums">{sisa}</strong> {item.satuan}, minimum{' '}
                        <span className="tabular-nums">{item.stok_minimum}</span> {item.satuan}).
                      </div>
                      {canInputMasuk && (
                        <button
                          type="button"
                          onClick={() => openDrawer('masuk', item.kode)}
                          className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center self-start rounded-full bg-[#155E3E] px-5 text-sm font-semibold text-white transition hover:bg-[#104A31] sm:self-auto"
                        >
                          + Stok Masuk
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
                      className="flex flex-col justify-between gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                    >
                      <div className="text-sm text-zinc-900 sm:text-base">
                        Batch <strong className="font-mono">{b.kode_batch}</strong> ({b.produk})
                        selisih label vs kemasan: kemasan{' '}
                        <strong className="tabular-nums">{b.kemasan_terisi}</strong>, label{' '}
                        <strong className="tabular-nums">{b.label_terpakai}</strong> (selisih{' '}
                        <strong className="tabular-nums">{diff}</strong>).
                      </div>
                      <a
                        href={`/batches/${encodeURIComponent(b.kode_batch)}?from=kemasan-label`}
                        className="inline-flex min-h-[40px] shrink-0 items-center justify-center self-start rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50 sm:self-auto"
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
                    className={`min-h-[44px] cursor-pointer rounded-full border px-4 text-sm transition sm:text-base ${
                      filter === t.key
                        ? 'border-[#155E3E] bg-[#155E3E] font-semibold text-white'
                        : 'border-zinc-200 bg-white font-medium text-zinc-700 hover:border-emerald-200 hover:text-[#155E3E]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <svg
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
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
                  className="min-h-[44px] w-full rounded-full border border-zinc-200 bg-white pl-11 pr-4 py-2 text-base text-zinc-900 placeholder:text-zinc-500 focus:border-[#155E3E] focus:outline-none"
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
                    className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border transition ${
                      urutan !== 'terbaru' || rentang !== 'semua'
                        ? 'border-[#155E3E] bg-[#155E3E] text-white'
                        : 'border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-50'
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
                    <div className="absolute left-0 z-20 mt-2 w-72 space-y-4 rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-xl sm:left-auto sm:right-0">
                      <label className="block text-sm font-semibold text-zinc-900">
                        Urutan
                        <select
                          value={urutan}
                          onChange={(e) => setUrutan(e.target.value as Urutan)}
                          className="mt-1.5 min-h-[42px] w-full rounded-2xl border border-zinc-200 bg-white px-3 text-sm font-normal text-zinc-900 focus:border-[#155E3E] focus:outline-none"
                        >
                          <option value="terbaru">Terbaru diubah</option>
                          <option value="terlama">Terlama diubah</option>
                          <option value="sedikit">Sisa paling sedikit</option>
                          <option value="nama">Nama A–Z</option>
                          <option value="nama-za">Nama Z–A</option>
                        </select>
                      </label>
                      <label className="block text-sm font-semibold text-zinc-900">
                        Waktu diubah
                        <select
                          value={rentang}
                          onChange={(e) => setRentang(e.target.value)}
                          className="mt-1.5 min-h-[42px] w-full rounded-2xl border border-zinc-200 bg-white px-3 text-sm font-normal text-zinc-900 focus:border-[#155E3E] focus:outline-none"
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
                        className="min-h-[42px] w-full cursor-pointer rounded-full border border-zinc-200 bg-white text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
                      >
                        Reset filter
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterTerbuka(false)}
                        className="min-h-[42px] w-full cursor-pointer rounded-full bg-[#155E3E] text-sm font-semibold text-white transition hover:bg-[#104A31]"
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
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-5 text-sm font-semibold text-white transition hover:bg-[#104A31] sm:text-base"
                  >
                    + Tambah Barang Baru
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
              {/* Mobile card list matching Bahan Baku */}
              {itemsTampil.length > 0 && (
                <div className="divide-y divide-[#E1E8E4] lg:hidden">
                  {itemsTampil.map((item) => {
                    const sisa = item.sisa;
                    const isHabis = sisa <= 0;
                    const isLow = sisa < item.stok_minimum;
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
                                  : 'text-[#155E3E]'
                              }`}
                            >
                              {item.nama}
                            </div>
                            <span
                              className={`text-sm font-semibold ${
                                item.jenis === 'kemasan'
                                  ? 'text-[#556B65]'
                                  : 'text-[#155E3E]'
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
                              className="min-h-[44px] w-full cursor-pointer rounded-full bg-[#155E3E] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#104A31]"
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
                                className="min-h-[44px] w-full cursor-pointer rounded-full border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50"
                              >
                                Hitung Ulang
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setRiwayatItem(item)}
                              className="min-h-[44px] w-full cursor-pointer rounded-full border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50"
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

              <div className="hidden overflow-auto lg:block">
                <table className="w-full min-w-[1000px] border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr className="border-b border-[#E1E8E4] text-sm font-bold uppercase tracking-wider text-[#556B65] bg-[#F5F7F5]">
                      <th className="py-4 pl-4 pr-2 xl:pl-6 xl:pr-4 text-left">Material</th>
                      <th className="py-4 px-2 xl:px-4 text-right">Masuk</th>
                      <th className="py-4 px-2 xl:px-4 text-right">Terpakai</th>
                      <th className="py-4 px-2 xl:px-4 text-right">Rusak</th>
                      <th className="py-4 px-2 xl:px-4 text-right">Sisa</th>
                      <th className="py-4 px-2 xl:px-4 text-right">Minimum</th>
                      <th className="py-4 px-2 xl:px-4 text-left">Status</th>
                      <th className="py-4 px-2 xl:px-4 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E8E4] text-base">
                    {itemsTampil.map((item) => {
                      const sisa = item.sisa;
                      const isHabis = sisa <= 0;
                      const isLow = sisa < item.stok_minimum;
                      return (
                        <tr
                          key={item.kode}
                          className="hover:bg-gray-100 transition-colors"
                        >
                          <td className="py-5 pl-4 pr-2 xl:pl-6 xl:pr-4 text-left">
                            <div
                              className={`font-semibold ${
                                item.jenis === 'kemasan' ? 'text-[#172B27]' : 'text-[#155E3E]'
                              }`}
                            >
                              {item.nama}
                            </div>
                            <span
                              className={`text-sm font-semibold ${
                                item.jenis === 'kemasan' ? 'text-[#556B65]' : 'text-[#155E3E]'
                              }`}
                            >
                              {item.jenis === 'kemasan' ? 'Kemasan' : 'Label'} · {item.kode}
                            </span>
                          </td>
                          <td className="py-5 px-2 xl:px-4 text-right tabular-nums text-[#172B27] whitespace-nowrap">
                            {item.masuk}
                          </td>
                          <td className="py-5 px-2 xl:px-4 text-right tabular-nums text-[#172B27] whitespace-nowrap">
                            {item.terpakai}
                          </td>
                          <td className="py-5 px-2 xl:px-4 text-right tabular-nums text-[#556B65] whitespace-nowrap">
                            {item.rusak}
                          </td>
                          <td
                            className={`py-5 px-2 xl:px-4 text-right tabular-nums font-bold whitespace-nowrap ${
                              isHabis ? 'text-red-600' : 'text-[#172B27]'
                            }`}
                          >
                            {sisa} {item.satuan}
                          </td>
                          <td className="py-5 px-2 xl:px-4 text-right tabular-nums text-[#556B65] whitespace-nowrap">
                            {item.stok_minimum} {item.satuan}
                          </td>
                          <td className="py-5 px-2 xl:px-4 text-left whitespace-nowrap">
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
                                  className="min-h-[40px] cursor-pointer whitespace-nowrap rounded-full bg-[#155E3E] px-4 text-sm font-semibold text-white transition hover:bg-[#104A31]"
                                >
                                  + Stok Masuk
                                </button>
                              )}
                              {canAdjust && (
                                <button
                                  type="button"
                                  onClick={() => openDrawer('opname', item.kode)}
                                  className="min-h-[40px] cursor-pointer whitespace-nowrap rounded-full border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50"
                                >
                                  Hitung Ulang
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setRiwayatItem(item)}
                                className="min-h-[40px] cursor-pointer whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50/50 px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50"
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
                    className="mt-3 inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-emerald-200 bg-white px-5 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50"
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
                <div className="px-6 py-12 text-center text-base text-zinc-500">
                  Memuat data kemasan &amp; label...
                </div>
              ) : loadError && items.length === 0 ? (
                <div role="alert" className="bg-rose-50/70 px-6 py-10 text-center">
                  <p className="text-lg font-semibold text-rose-800">
                    Gagal memuat data kemasan &amp; label
                  </p>
                  <p className="mt-1 text-base text-rose-700">{loadError}</p>
                  <button
                    type="button"
                    onClick={() => void muatData()}
                    className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-rose-300 bg-white px-5 text-sm font-semibold text-rose-800 transition hover:bg-rose-50"
                  >
                    Coba lagi
                  </button>
                </div>
              ) : items.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-lg font-semibold text-zinc-900">Belum ada barang</p>
                  {canManageMaster ? (
                    <button
                      type="button"
                      onClick={() => openDrawer('master')}
                      className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31]"
                    >
                      + Tambah Barang Baru
                    </button>
                  ) : (
                    <p className="mt-2 text-base text-zinc-500">Minta Admin menambahkan barang.</p>
                  )}
                </div>
              ) : null}
            </div>
          </section>

      {/* POP UP FORM */}
      {drawer && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/35 p-4 sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) tutupDrawer();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="judul-form-barang"
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-zinc-200/80 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 px-6 py-4">
              <h2 id="judul-form-barang" className="text-lg font-bold text-zinc-900">
                {drawer === 'masuk' && 'Catat Stok Masuk'}
                {drawer === 'opname' && 'Hitung Ulang Stok'}
                {drawer === 'master' && 'Tambah Barang Baru'}
              </h2>
              <button
                type="button"
                onClick={tutupDrawer}
                disabled={menyimpan}
                aria-label="Tutup dialog"
                className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-y-auto p-6">
              {/* Pesan gagal ditampilkan di dalam pop up supaya tidak tertutup */}
              {toast?.type === 'err' && (
                <p role="alert" className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
                  {toast.text}
                </p>
              )}
              {drawer === 'masuk' && (
                <form onSubmit={handleMasukSubmit} className="space-y-4">
                  <div className="rounded-2xl bg-zinc-50 px-4 py-3 text-base font-bold text-zinc-900">
                    {items.find((i) => i.kode === selectedKode)?.nama}
                  </div>
                  <div>
                    <label htmlFor="masuk-tanggal" className="mb-1.5 block text-sm font-semibold text-zinc-900">
                      Tanggal
                    </label>
                    <input
                      id="masuk-tanggal"
                      type="date"
                      value={tanggal}
                      onChange={(e) => setTanggal(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                    />
                  </div>
                  <div>
                    <label htmlFor="masuk-jumlah" className="mb-1.5 block text-sm font-semibold text-zinc-900">
                      Jumlah Masuk (pcs)
                    </label>
                    <input
                      id="masuk-jumlah"
                      type="text"
                      inputMode="numeric"
                      placeholder="200"
                      value={jumlah}
                      onChange={(e) => /^\d*$/.test(e.target.value) && setJumlah(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm tabular-nums text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                    />
                  </div>
                  <div>
                    <label htmlFor="masuk-catatan" className="mb-1.5 block text-sm font-semibold text-zinc-900">
                      Catatan
                    </label>
                    <input
                      id="masuk-catatan"
                      type="text"
                      placeholder="Supplier / keterangan"
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                    />
                  </div>
                  <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={tutupDrawer}
                      disabled={menyimpan}
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={menyimpan}
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31] disabled:opacity-50"
                    >
                      {menyimpan ? 'Menyimpan...' : 'Simpan Stok Masuk'}
                    </button>
                  </div>
                </form>
              )}

              {drawer === 'opname' && (
                <form onSubmit={handleOpnameSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="opname-barang" className="mb-1.5 block text-sm font-semibold text-zinc-900">
                      Item Kemasan / Label
                    </label>
                    <select
                      id="opname-barang"
                      value={selectedKode}
                      onChange={(e) => setSelectedKode(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                    >
                      {items.map((i) => (
                        <option key={i.kode} value={i.kode}>
                          {i.kode} — {i.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="opname-selisih" className="mb-1.5 block text-sm font-semibold text-zinc-900">
                      Selisih (+/- pcs)
                    </label>
                    <input
                      id="opname-selisih"
                      type="text"
                      inputMode="text"
                      placeholder="-5 atau 10"
                      value={jumlah}
                      onChange={(e) => /^-?\d*$/.test(e.target.value) && setJumlah(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm tabular-nums text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                    />
                  </div>
                  {jadiMinus ? (
                    <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
                      Stok tidak boleh negatif. Sisa sekarang {sisaTerpilih} pcs, jadi paling banyak
                      bisa dikurangi {Math.max(0, sisaTerpilih)} pcs.
                    </p>
                  ) : (
                    <div className="flex items-center justify-between rounded-2xl bg-zinc-50 px-4 py-3 text-sm">
                      <span className="text-zinc-600">
                        Sisa sekarang {sisaTerpilih} pcs · Setelah disimpan
                      </span>
                      <span className="font-bold tabular-nums text-zinc-900">
                        {sisaBaru} pcs
                      </span>
                    </div>
                  )}
                  <div>
                    <label htmlFor="opname-alasan" className="mb-1.5 block text-sm font-semibold text-zinc-900">
                      Alasan Penyesuaian (Wajib)
                    </label>
                    <input
                      id="opname-alasan"
                      type="text"
                      placeholder="Hasil hitung ulang fisik"
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                    />
                  </div>
                  <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={tutupDrawer}
                      disabled={menyimpan}
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={jadiMinus || menyimpan}
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {menyimpan ? 'Menyimpan...' : 'Simpan Hitung Ulang'}
                    </button>
                  </div>
                </form>
              )}

              {drawer === 'master' && (
                <form onSubmit={handleMasterSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-2">
                    {(['kemasan', 'label'] as ItemType[]).map((jenis) => (
                      <button
                        key={jenis}
                        type="button"
                        aria-pressed={masterJenis === jenis}
                        onClick={() => setMasterJenis(jenis)}
                        className={`min-h-[44px] cursor-pointer rounded-full border text-sm font-semibold transition ${
                          masterJenis === jenis
                            ? 'border-[#155E3E] bg-[#155E3E] text-white'
                            : 'border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50'
                        }`}
                      >
                        {jenis === 'kemasan' ? 'Kemasan' : 'Label'}
                      </button>
                    ))}
                  </div>
                  <div>
                    <label htmlFor="barang-nama" className="mb-1.5 block text-sm font-semibold text-zinc-900">
                      Nama Barang
                    </label>
                    <input
                      id="barang-nama"
                      type="text"
                      placeholder="Standing pouch"
                      value={masterNama}
                      onChange={(e) => setMasterNama(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                    />
                  </div>
                  {masterJenis === 'kemasan' && (
                    <div>
                      <label htmlFor="barang-berat" className="mb-1.5 block text-sm font-semibold text-zinc-900">
                        Berat (gram)
                      </label>
                      <input
                        id="barang-berat"
                        type="text"
                        inputMode="numeric"
                        placeholder="100"
                        value={masterBerat}
                        onChange={(e) => /^\d*$/.test(e.target.value) && setMasterBerat(e.target.value)}
                        className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm tabular-nums text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                      />
                    </div>
                  )}
                  {masterJenis === 'label' && (
                    <div>
                      <label htmlFor="barang-ukuran" className="mb-1.5 block text-sm font-semibold text-zinc-900">
                        Ukuran
                      </label>
                      <input
                        id="barang-ukuran"
                        type="text"
                        placeholder="7 x 10 cm"
                        value={masterUkuran}
                        onChange={(e) => setMasterUkuran(e.target.value)}
                        className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                      />
                    </div>
                  )}
                  <div>
                    <label htmlFor="barang-jumlah" className="mb-1.5 block text-sm font-semibold text-zinc-900">
                      Jumlah sekarang (boleh kosong)
                    </label>
                    <input
                      id="barang-jumlah"
                      type="text"
                      inputMode="numeric"
                      value={masterJumlah}
                      onChange={(e) => /^\d*$/.test(e.target.value) && setMasterJumlah(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm tabular-nums text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                    />
                  </div>
                  <div>
                    <label htmlFor="barang-minimum" className="mb-1.5 block text-sm font-semibold text-zinc-900">
                      Stok minimum (pcs)
                    </label>
                    <input
                      id="barang-minimum"
                      type="text"
                      inputMode="numeric"
                      value={masterMin}
                      onChange={(e) => /^\d*$/.test(e.target.value) && setMasterMin(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm tabular-nums text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                    />
                    <p className="mt-1 text-xs text-zinc-500">
                      Stok menjadi “Stok menipis” sampai 10 unit di atas batas minimum.
                    </p>
                  </div>
                  <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={tutupDrawer}
                      disabled={menyimpan}
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={menyimpan}
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31] disabled:opacity-50"
                    >
                      {menyimpan ? 'Menyimpan...' : 'Simpan Barang'}
                    </button>
                  </div>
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