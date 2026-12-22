'use client';

import React, { useEffect, useState } from 'react';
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

// Jumlah baris sebelum tombol "Tampilkan semua" ditekan
const BARIS_AWAL = 5;

type Urutan = 'terbaru' | 'terlama' | 'nama' | 'nama-za' | 'sedikit';

// Waktu terakhir diubah dalam angka, supaya bisa dibandingkan
const waktuUbah = (item: StockItem) =>
  item.terakhir_diubah ? new Date(item.terakhir_diubah).getTime() : 0;

const CARD_SHADOW =
  'shadow-[0_4px_16px_-2px_rgba(23,43,39,0.09),0_1px_4px_-1px_rgba(23,43,39,0.05)]';

export default function KemasanLabelPage() {
  const [role, setRole] = useState<UserRole>('PENGURUS');
  const [items, setItems] = useState<StockItem[]>([]);
  const [batches, setBatches] = useState<BatchReconciliation[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [urutan, setUrutan] = useState<Urutan>('terbaru');
  const [rentang, setRentang] = useState('semua'); // 'semua' atau jumlah hari
  const [filterTerbuka, setFilterTerbuka] = useState(false);
  const [tampilSemua, setTampilSemua] = useState(false);
  const [riwayatItem, setRiwayatItem] = useState<StockItem | null>(null);
  const [drawer, setDrawer] = useState<DrawerMode>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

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

  const canInputMasuk = role === 'ADMIN' || role === 'PENGURUS' || role === 'OPERATOR';
  const canAdjust = role === 'ADMIN' || role === 'PENGURUS';
  const canManageMaster = role === 'ADMIN';

  const lowItems = items.filter((i) => i.sisa < i.stok_minimum);
  const diffBatches = batches.filter((b) => b.selisih !== 0);
  const hasAlerts = lowItems.length > 0 || diffBatches.length > 0;

  // Ambil data terbaru dari database
  async function muatData() {
    try {
      const [stok, rekonsiliasi] = await Promise.all([
        ambilData<StockItem[]>('/stock'),
        ambilData<BatchReconciliation[]>('/reconciliation'),
      ]);
      setItems(stok);
      setBatches(rekonsiliasi);
    } catch (error) {
      tampilkanError(error);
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
      await kirimData(path, role, data);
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
    if (filter === 'low') return item.sisa < item.stok_minimum;
    return true;
  });

  const urutanItems = [...filteredItems].sort((a, b) => {
    if (urutan === 'nama') return a.nama.localeCompare(b.nama, 'id');
    if (urutan === 'nama-za') return b.nama.localeCompare(a.nama, 'id');
    if (urutan === 'sedikit') return a.sisa - b.sisa;
    if (urutan === 'terlama') return waktuUbah(a) - waktuUbah(b);
    return waktuUbah(b) - waktuUbah(a);
  });

  const itemsTampil = tampilSemua ? urutanItems : urutanItems.slice(0, BARIS_AWAL);

  function openDrawer(mode: DrawerMode, kode?: string) {
    setSelectedKode(kode ?? items[0]?.kode ?? '');
    setTanggal(hariIni());
    setJumlah('');
    setCatatan('');
    setDrawer(mode);
  }

  function handleMasukSubmit(e: React.FormEvent) {
    e.preventDefault();
    const qty = Number(jumlah);
    if (!qty || qty <= 0) {
      setToast({ type: 'err', text: 'Jumlah masuk harus lebih dari 0.' });
      return;
    }
    simpan(
      '/receipts',
      { jenis: jenisTerpilih, kode: selectedKode, tanggal, jumlah: qty, catatan },
      `Stok masuk +${qty} pcs berhasil dicatat.`,
    );
  }

  function handleOpnameSubmit(e: React.FormEvent) {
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
    // Aturan R-02 (stok tidak boleh negatif) diperiksa oleh API
    simpan(
      '/adjustments',
      { jenis: jenisTerpilih, kode: selectedKode, tanggal, selisih: delta, alasan: catatan },
      'Hasil hitung ulang berhasil disimpan.',
    );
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

    const kode = buatKode(masterJenis);
    const stok_minimum = Math.max(0, Number(masterMin) || 0);
    const data =
      masterJenis === 'kemasan'
        ? { kode_kemasan: kode, nama_ukuran: nama, stok_minimum }
        : { kode_label: kode, nama_varian: nama, ukuran: masterUkuran, stok_minimum };

    try {
      // 1. Daftarkan barangnya
      await kirimData(`/master/${masterJenis}`, role, data);
      // 2. Kalau sudah punya stok, catat sebagai stok masuk pertama
      if (jumlahAwal > 0) {
        await kirimData('/receipts', role, {
          jenis: masterJenis,
          kode,
          tanggal: hariIni(),
          jumlah: jumlahAwal,
          catatan: 'Stok awal',
        });
      }
      setDrawer(null);
      setToast({ type: 'ok', text: `${nama} sudah ditambahkan.` });
      setMasterNama('');
      setMasterUkuran('');
      setMasterJumlah('');
    } catch (error) {
      tampilkanError(error);
    }
    await muatData();
  }

  return (
    <div className="min-h-screen bg-[#F5F7F5] text-[#172B27] font-sans antialiased flex">
      {/* SIDEBAR (#075B46) */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 w-64 shrink-0 bg-[#075B46] text-white flex flex-col justify-between p-4 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="flex items-center justify-between px-2 py-2 mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E8F5F0] text-[#075B46] flex items-center justify-center font-bold text-sm shrink-0">
                JJ
              </div>
              <div className="leading-tight">
                <div className="text-base font-bold text-white">Jagung Jaya</div>
                <div className="text-xs text-white/75">Koperasi · ICARE BRMP</div>
              </div>
            </div>
            <button
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden text-base text-white/80 px-2 py-1"
            >
              ✕
            </button>
          </div>

          <nav aria-label="Navigasi utama" className="flex flex-col gap-5">
            <div>
              <div className="px-3 mb-1.5 text-xs font-semibold uppercase tracking-wider text-white/75">
                Ikhtisar
              </div>
              <button className="w-full text-left flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-base font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors">
                Dashboard
              </button>
            </div>

            <div>
              <div className="px-3 mb-1.5 text-xs font-semibold uppercase tracking-wider text-white/75">
                Inventaris
              </div>
              <div className="flex flex-col gap-1">
                <button className="w-full text-left flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-base font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors">
                  Bahan Baku
                </button>
                <button
                  aria-current="page"
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-base font-semibold bg-white/15 text-white ring-1 ring-white/15"
                >
                  <span>Kemasan &amp; Label</span>
                  <span className="w-2 h-2 rounded-full bg-[#F5BD28]" />
                </button>
                <button className="w-full text-left flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-base font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors">
                  Perlengkapan
                </button>
              </div>
            </div>

            <div>
              <div className="px-3 mb-1.5 text-xs font-semibold uppercase tracking-wider text-white/75">
                Produksi
              </div>
              <div className="flex flex-col gap-1">
                <button className="w-full text-left flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-base font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors">
                  Batch Produksi
                </button>
                <button className="w-full text-left flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-base font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors">
                  Produk Keluar
                </button>
                <button className="w-full text-left flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-base font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors">
                  Laporan
                </button>
              </div>
            </div>
          </nav>
        </div>

        <div className="rounded-xl bg-white/10 border border-white/10 p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-white text-[#075B46] font-bold text-sm flex items-center justify-center shrink-0">
            DL
          </div>
          <div className="min-w-0 leading-tight">
            <div className="text-sm font-semibold text-white truncate">Dewi Lestari</div>
            <div className="text-xs text-white/85 truncate">{role} · KWT Dahlia</div>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="px-4 sm:px-8 h-16 flex items-center justify-between border-b border-[#E1E8E4] bg-white sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu"
              className="lg:hidden w-11 h-11 flex items-center justify-center rounded-lg border border-[#E1E8E4]"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <h1 className="text-xl font-bold tracking-tight text-[#172B27]">
              Kemasan &amp; Label
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline text-base font-medium text-[#556B65]">
              23 Nov 2026
            </span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="text-base bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-1.5 font-medium text-[#172B27]"
            >
              <option value="ADMIN">Admin</option>
              <option value="PENGURUS">Pengurus</option>
              <option value="OPERATOR">Operator</option>
              <option value="PEMBINA">Pembina</option>
            </select>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-7 flex flex-col gap-6 w-full">
          {toast && (
            <div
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
                      className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="text-base text-[#172B27]">
                        <strong>{item.nama}</strong> stok menipis (sisa{' '}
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
                      {canAdjust && (
                        <button
                          type="button"
                          onClick={() => openDrawer('opname', b.kode_kemasan ?? undefined)}
                          className="px-4 py-2 rounded-xl bg-white border border-[#172B27]/25 text-[#172B27] text-base font-semibold hover:bg-[#F5F7F5] transition-colors shrink-0 self-start sm:self-auto"
                        >
                          Hitung Ulang
                        </button>
                      )}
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
              <div className={`overflow-auto ${tampilSemua ? 'max-h-[70vh]' : ''}`}>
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
                      const isLow = sisa < item.stok_minimum;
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
                          <td className="py-5 px-2 xl:px-4 text-center tabular-nums font-bold text-[#172B27] whitespace-nowrap">
                            {sisa} {item.satuan}
                          </td>
                          <td className="py-5 px-2 xl:px-4 text-center tabular-nums text-[#556B65] whitespace-nowrap">
                            {item.stok_minimum} {item.satuan}
                          </td>
                          <td className="py-5 px-2 xl:px-4 text-center whitespace-nowrap">
                            {isLow ? (
                              <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#F5BD28] text-[#172B27] text-sm font-semibold whitespace-nowrap">
                                Stok menipis
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#E8F5F0] text-[#075B46] text-sm font-semibold whitespace-nowrap">
                                Aman
                              </span>
                            )}
                          </td>
                          <td className="py-5 px-2 text-center">
                            <div className="flex items-center justify-center gap-2">
                              {canInputMasuk && (
                                <button
                                  type="button"
                                  onClick={() => openDrawer('masuk', item.kode)}
                                  className="px-3.5 py-2 rounded-lg bg-[#075B46] text-white text-base font-semibold hover:bg-[#07966D] transition-colors whitespace-nowrap"
                                >
                                  + Stok
                                </button>
                              )}
                              {canAdjust && (
                                <button
                                  type="button"
                                  onClick={() => openDrawer('opname', item.kode)}
                                  className="px-3.5 py-2 rounded-lg bg-white border border-[#172B27]/25 text-[#172B27] text-base font-semibold hover:bg-[#F5F7F5] transition-colors whitespace-nowrap"
                                >
                                  Hitung Ulang
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setRiwayatItem(item)}
                                className="px-3.5 py-2 rounded-lg bg-[#F5F7F5] border border-[#075B46]/30 text-[#075B46] text-base font-semibold hover:bg-white transition-colors whitespace-nowrap"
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
              {filteredItems.length > BARIS_AWAL && (
                <div className="border-t border-[#E1E8E4] p-3 flex flex-wrap items-center justify-center gap-3">
                  <span className="text-base text-[#556B65]">
                    Menampilkan {itemsTampil.length} dari {filteredItems.length} barang
                  </span>
                  <button
                    type="button"
                    onClick={() => setTampilSemua(!tampilSemua)}
                    className="px-4 py-2 rounded-xl border border-[#075B46] text-[#075B46] text-base font-semibold"
                  >
                    {tampilSemua ? 'Tampilkan sedikit' : 'Tampilkan semua'}
                  </button>
                </div>
              )}
              {items.length === 0 && (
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
              )}
            </div>
          </section>
        </main>
      </div>

      {/* SLIDE-OVER DRAWER */}
      {drawer && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/25 backdrop-blur-[1px]">
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col rounded-l-2xl">
            <div className="px-6 py-4 border-b border-[#E1E8E4] flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#172B27]">
                {drawer === 'masuk' && 'Catat Stok Masuk'}
                {drawer === 'opname' && 'Hitung Ulang Stok'}
                {drawer === 'master' && 'Tambah Barang Baru'}
              </h2>
              <button
                onClick={() => setDrawer(null)}
                className="text-base text-[#556B65] hover:text-[#172B27]"
              >
                Tutup
              </button>
            </div>

            <div className="p-6 flex-1 overflow-y-auto">
              {drawer === 'masuk' && (
                <form onSubmit={handleMasukSubmit} className="space-y-4">
                  <div className="text-lg font-bold">
                    {items.find((i) => i.kode === selectedKode)?.nama}
                  </div>
                  <div>
                    <label className="block text-base font-medium text-[#556B65] mb-1">
                      Tanggal
                    </label>
                    <input
                      type="date"
                      value={tanggal}
                      onChange={(e) => setTanggal(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base"
                    />
                  </div>
                  <div>
                    <label className="block text-base font-medium text-[#556B65] mb-1">
                      Jumlah Masuk (pcs)
                    </label>
                    <input
                      type="number"
                      min="1"
                      placeholder="200"
                      value={jumlah}
                      onChange={(e) => setJumlah(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-base font-medium text-[#556B65] mb-1">
                      Catatan
                    </label>
                    <input
                      type="text"
                      placeholder="Supplier / keterangan"
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-[#07966D] hover:bg-[#075B46] text-white text-base font-semibold py-3 rounded-xl transition-colors"
                  >
                    Simpan Stok Masuk
                  </button>
                </form>
              )}

              {drawer === 'opname' && (
                <form onSubmit={handleOpnameSubmit} className="space-y-4">
                  <div>
                    <label className="block text-base font-medium text-[#556B65] mb-1">
                      Item Kemasan / Label
                    </label>
                    <select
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
                    <label className="block text-base font-medium text-[#556B65] mb-1">
                      Selisih (+/- pcs)
                    </label>
                    <input
                      type="number"
                      placeholder="-5 atau 10"
                      value={jumlah}
                      onChange={(e) => setJumlah(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-base font-medium text-[#556B65] mb-1">
                      Alasan Penyesuaian (Wajib)
                    </label>
                    <input
                      type="text"
                      placeholder="Hasil hitung ulang fisik"
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-[#075B46] hover:bg-[#07966D] text-white text-base font-semibold py-3 rounded-xl transition-colors"
                  >
                    Simpan Hitung Ulang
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
                    <label className="block text-base font-medium text-[#556B65] mb-1">
                      Nama Barang
                    </label>
                    <input
                      type="text"
                      placeholder="Standing pouch 100 g"
                      value={masterNama}
                      onChange={(e) => setMasterNama(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base"
                    />
                  </div>
                  {masterJenis === 'label' && (
                    <div>
                      <label className="block text-base font-medium text-[#556B65] mb-1">
                        Ukuran
                      </label>
                      <input
                        type="text"
                        placeholder="7 x 10 cm"
                        value={masterUkuran}
                        onChange={(e) => setMasterUkuran(e.target.value)}
                        className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-base font-medium text-[#556B65] mb-1">
                      Jumlah sekarang (boleh kosong)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={masterJumlah}
                      onChange={(e) => setMasterJumlah(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-base font-medium text-[#556B65] mb-1">
                      Ingatkan kalau sisa di bawah (pcs)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={masterMin}
                      onChange={(e) => setMasterMin(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base tabular-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-[#07966D] hover:bg-[#075B46] text-white text-base font-semibold py-3 rounded-xl transition-colors"
                  >
                    Simpan Barang
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {riwayatItem && <Riwayat item={riwayatItem} onClose={() => setRiwayatItem(null)} />}
    </div>
  );
}