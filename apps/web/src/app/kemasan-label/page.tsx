'use client';

import React, { useState } from 'react';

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
  stokMinimum: number;
}

interface BatchReconciliation {
  kodeBatch: string;
  tanggal: string;
  produk: string;
  kemasanKode: string;
  kemasanTerisi: number;
  labelTerpakai: number;
}

const INITIAL_ITEMS: StockItem[] = [
  {
    kode: 'KMS-01',
    nama: 'Kemasan 250 g (Standing pouch)',
    jenis: 'kemasan',
    satuan: 'pcs',
    masuk: 500,
    terpakai: 320,
    rusak: 5,
    penyesuaian: 0,
    stokMinimum: 100,
  },
  {
    kode: 'KMS-02',
    nama: 'Kemasan 500 g (Standing pouch)',
    jenis: 'kemasan',
    satuan: 'pcs',
    masuk: 120,
    terpakai: 45,
    rusak: 0,
    penyesuaian: 0,
    stokMinimum: 100,
  },
  {
    kode: 'LBL-01',
    nama: 'Label cookies jagung',
    jenis: 'label',
    ukuran: '7 x 10 cm',
    satuan: 'pcs',
    masuk: 600,
    terpakai: 320,
    rusak: 10,
    penyesuaian: 0,
    stokMinimum: 100,
  },
];

const INITIAL_RECONCILIATION: BatchReconciliation[] = [
  {
    kodeBatch: 'CKJ-261120-01',
    tanggal: '20 Nov 2026',
    produk: 'Cookies jagung 500 g',
    kemasanKode: 'KMS-02',
    kemasanTerisi: 45,
    labelTerpakai: 45,
  },
  {
    kodeBatch: 'CKJ-261116-01',
    tanggal: '16 Nov 2026',
    produk: 'Cookies jagung 250 g',
    kemasanKode: 'KMS-01',
    kemasanTerisi: 100,
    labelTerpakai: 97,
  },
  {
    kodeBatch: 'CKJ-261101-01',
    tanggal: '01 Nov 2026',
    produk: 'Cookies jagung 250 g',
    kemasanKode: 'KMS-01',
    kemasanTerisi: 150,
    labelTerpakai: 150,
  },
];

function hitungSisa(item: StockItem) {
  return item.masuk - item.terpakai - item.rusak + item.penyesuaian;
}

const CARD_SHADOW =
  'shadow-[0_4px_16px_-2px_rgba(23,43,39,0.09),0_1px_4px_-1px_rgba(23,43,39,0.05)]';

export default function KemasanLabelPage() {
  const [role, setRole] = useState<UserRole>('PENGURUS');
  const [items, setItems] = useState<StockItem[]>(INITIAL_ITEMS);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [drawer, setDrawer] = useState<DrawerMode>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Form states
  const [selectedKode, setSelectedKode] = useState('KMS-02');
  const [tanggal, setTanggal] = useState('2026-11-23');
  const [jumlah, setJumlah] = useState('');
  const [catatan, setCatatan] = useState('');

  // Master form
  const [masterJenis, setMasterJenis] = useState<ItemType>('kemasan');
  const [masterKode, setMasterKode] = useState('');
  const [masterNama, setMasterNama] = useState('');
  const [masterUkuran, setMasterUkuran] = useState('');
  const [masterMin, setMasterMin] = useState('100');

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const canInputMasuk = role === 'ADMIN' || role === 'PENGURUS' || role === 'OPERATOR';
  const canAdjust = role === 'ADMIN' || role === 'PENGURUS';
  const canManageMaster = role === 'ADMIN';

  const lowItems = items.filter((i) => hitungSisa(i) < i.stokMinimum);
  const diffBatches = INITIAL_RECONCILIATION.filter(
    (b) => b.labelTerpakai !== b.kemasanTerisi
  );
  const hasAlerts = lowItems.length > 0 || diffBatches.length > 0;

  const filteredItems = items.filter((item) => {
    const sisa = hitungSisa(item);
    const matchSearch =
      item.nama.toLowerCase().includes(search.toLowerCase()) ||
      item.kode.toLowerCase().includes(search.toLowerCase());
    if (!matchSearch) return false;
    if (filter === 'kemasan') return item.jenis === 'kemasan';
    if (filter === 'label') return item.jenis === 'label';
    if (filter === 'low') return sisa < item.stokMinimum;
    return true;
  });

  function openDrawer(mode: DrawerMode, kode?: string) {
    if (kode) setSelectedKode(kode);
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
    setItems((prev) =>
      prev.map((i) => (i.kode === selectedKode ? { ...i, masuk: i.masuk + qty } : i))
    );
    setDrawer(null);
    setToast({ type: 'ok', text: `Stok masuk +${qty} pcs berhasil dicatat.` });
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
    const target = items.find((i) => i.kode === selectedKode);
    if (!target) return;
    if (hitungSisa(target) + delta < 0) {
      setToast({ type: 'err', text: 'Ditolak (R-02): Sisa stok tidak boleh negatif.' });
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.kode === selectedKode ? { ...i, penyesuaian: i.penyesuaian + delta } : i))
    );
    setDrawer(null);
    setToast({ type: 'ok', text: 'Hasil hitung ulang berhasil disimpan.' });
  }

  function handleMasterSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!masterKode.trim() || !masterNama.trim()) {
      setToast({ type: 'err', text: 'Kode dan nama item wajib diisi.' });
      return;
    }
    setItems((prev) => [
      ...prev,
      {
        kode: masterKode.trim().toUpperCase(),
        nama: masterNama.trim(),
        jenis: masterJenis,
        ukuran: masterJenis === 'label' ? masterUkuran.trim() || '-' : undefined,
        satuan: 'pcs',
        masuk: 0,
        terpakai: 0,
        rusak: 0,
        penyesuaian: 0,
        stokMinimum: Math.max(0, Number(masterMin) || 0),
      },
    ]);
    setMasterKode('');
    setMasterNama('');
    setMasterUkuran('');
    setDrawer(null);
    setToast({ type: 'ok', text: 'Master item baru berhasil ditambahkan.' });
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
              className="lg:hidden text-base font-medium px-3 py-1.5 rounded-lg border border-[#E1E8E4]"
            >
              Menu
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

        <main className="flex-1 px-4 sm:px-8 py-7 flex flex-col gap-6 max-w-[1160px] w-full mx-auto">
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
                  const sisa = hitungSisa(item);
                  return (
                    <div
                      key={item.kode}
                      className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="text-base text-[#172B27]">
                        <strong>{item.nama}</strong> stok menipis (sisa{' '}
                        <strong className="tabular-nums">{sisa}</strong> {item.satuan}, minimum{' '}
                        <span className="tabular-nums">{item.stokMinimum}</span> {item.satuan}).
                      </div>
                      {canInputMasuk && (
                        <button
                          type="button"
                          onClick={() => openDrawer('masuk', item.kode)}
                          className="px-4 py-2 rounded-xl bg-[#075B46] text-white text-base font-semibold hover:bg-[#07966D] transition-colors shrink-0 self-start sm:self-auto"
                        >
                          + Stok Masuk
                        </button>
                      )}
                    </div>
                  );
                })}

                {diffBatches.map((b) => {
                  const diff = b.labelTerpakai - b.kemasanTerisi;
                  return (
                    <div
                      key={b.kodeBatch}
                      className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="text-base text-[#172B27]">
                        Batch <strong className="font-mono">{b.kodeBatch}</strong> ({b.produk})
                        selisih label vs kemasan: kemasan{' '}
                        <strong className="tabular-nums">{b.kemasanTerisi}</strong>, label{' '}
                        <strong className="tabular-nums">{b.labelTerpakai}</strong> (selisih{' '}
                        <strong className="tabular-nums">{diff}</strong>).
                      </div>
                      {canAdjust && (
                        <button
                          type="button"
                          onClick={() => openDrawer('opname', b.kemasanKode)}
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
                <input
                  type="search"
                  placeholder="Cari material..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full sm:w-64 px-4 py-2 text-base rounded-xl border border-[#E1E8E4] bg-white text-[#172B27] placeholder:text-[#556B65] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#07966D]"
                />
                {canManageMaster && (
                  <button
                    type="button"
                    onClick={() => openDrawer('master')}
                    className="px-4 py-2 rounded-xl bg-white border border-[#E1E8E4] text-base font-semibold text-[#172B27] hover:bg-[#F5F7F5] shadow-sm transition-colors"
                  >
                    + Master
                  </button>
                )}
                {canInputMasuk && (
                  <button
                    type="button"
                    onClick={() => openDrawer('masuk')}
                    className="px-4 py-2 rounded-xl bg-[#075B46] text-white text-base font-semibold hover:bg-[#07966D] shadow-sm transition-colors"
                  >
                    + Stok Masuk
                  </button>
                )}
              </div>
            </div>

            <div
              className={`bg-white rounded-2xl border border-[#E1E8E4] ${CARD_SHADOW} overflow-hidden`}
            >
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-[#E1E8E4] text-sm font-bold uppercase tracking-wider text-[#556B65] bg-[#F5F7F5]">
                      <th className="py-4 pl-6 pr-4 text-left">Material</th>
                      <th className="py-4 px-4 text-right">Masuk</th>
                      <th className="py-4 px-4 text-right">Terpakai</th>
                      <th className="py-4 px-4 text-right">Rusak</th>
                      <th className="py-4 px-4 text-right">Sisa</th>
                      <th className="py-4 px-4 text-right">Minimum</th>
                      <th className="py-4 px-4 text-left">Status</th>
                      <th className="py-4 pl-4 pr-6 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E8E4] text-base">
                    {filteredItems.map((item) => {
                      const sisa = hitungSisa(item);
                      const isLow = sisa < item.stokMinimum;
                      return (
                        <tr
                          key={item.kode}
                          className="hover:bg-[#F5F7F5]/60 transition-colors"
                        >
                          <td className="py-5 pl-6 pr-4 text-left">
                            <div className="font-semibold text-[#172B27]">{item.nama}</div>
                            <div className="font-mono text-sm text-[#556B65] mt-0.5">
                              {item.kode}
                            </div>
                          </td>
                          <td className="py-5 px-4 text-right tabular-nums text-[#172B27] whitespace-nowrap">
                            {item.masuk}
                          </td>
                          <td className="py-5 px-4 text-right tabular-nums text-[#172B27] whitespace-nowrap">
                            {item.terpakai}
                          </td>
                          <td className="py-5 px-4 text-right tabular-nums text-[#556B65] whitespace-nowrap">
                            {item.rusak}
                          </td>
                          <td className="py-5 px-4 text-right tabular-nums font-bold text-[#172B27] whitespace-nowrap">
                            {sisa} {item.satuan}
                          </td>
                          <td className="py-5 px-4 text-right tabular-nums text-[#556B65] whitespace-nowrap">
                            {item.stokMinimum} {item.satuan}
                          </td>
                          <td className="py-5 px-4 text-left whitespace-nowrap">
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
                          <td className="py-5 pl-4 pr-6 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-2">
                              {canInputMasuk && (
                                <button
                                  type="button"
                                  onClick={() => openDrawer('masuk', item.kode)}
                                  className="px-3.5 py-2 rounded-lg bg-[#075B46] text-white text-base font-semibold hover:bg-[#07966D] transition-colors whitespace-nowrap"
                                >
                                  + Masuk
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
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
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
                {drawer === 'master' && 'Tambah Master Kemasan / Label'}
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
                  <div>
                    <label className="block text-base font-medium text-[#556B65] mb-1">Jenis</label>
                    <select
                      value={masterJenis}
                      onChange={(e) => setMasterJenis(e.target.value as ItemType)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base"
                    >
                      <option value="kemasan">Master Kemasan</option>
                      <option value="label">Master Label</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-base font-medium text-[#556B65] mb-1">Kode</label>
                    <input
                      type="text"
                      placeholder={masterJenis === 'kemasan' ? 'KMS-03' : 'LBL-02'}
                      value={masterKode}
                      onChange={(e) => setMasterKode(e.target.value)}
                      className="w-full bg-[#F5F7F5] border border-[#E1E8E4] rounded-xl px-3 py-2.5 text-base font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-base font-medium text-[#556B65] mb-1">
                      Nama / Varian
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
                      Stok Minimum (pcs)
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
                    Tambah Master
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
