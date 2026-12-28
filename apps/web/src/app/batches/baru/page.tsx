'use client';

import { apiFetch } from '@/lib/api-client';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useKonfirmasi } from '@/components/Konfirmasi';
import { AppShell } from '@/components/AppShell';
import { fetchDashboard } from '@/lib/api';
import {
  addDaysIso,
  createBatch,
  fetchKodeBatchBerikutnya,
  fetchProducts,
  formatTanggalID,
  JENIS_MATERIAL_OPTIONS,
  type JenisMaterial,
  type MasterProduk,
} from '@/lib/batches';
import { adaResep, hitungMaterial } from '@/lib/resep';
import { getTodayJakartaIso } from '@/lib/utils';

interface MaterialRow {
  jenis: JenisMaterial;
  kode_material: string;
  jumlah_terpakai: string;
  jumlah_rusak: string;
}

interface MaterialOption {
  kode: string;
  nama: string;
  jenis: JenisMaterial;
  sisa: number;
  satuan: string;
}
interface LotBahan {
  id: number;
  tanggal: string;
  kode_bahan: string;
  nama_bahan: string;
  sumber: string;
  no_lot: string | null;
}

export default function NewBatchPage() {
  const router = useRouter();
  const [produkOptions, setProdukOptions] = useState<MasterProduk[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  // Bagian 1: Info Batch
  const [tanggalProduksi, setTanggalProduksi] = useState(getTodayJakartaIso);
  const [kodeProduk, setKodeProduk] = useState('');
  const [pelaksana, setPelaksana] = useState('KWT Dahlia Indah');
  const [catatan, setCatatan] = useState('');

  // Bagian 2: Hasil Produksi
  const [jumlahDiproduksi, setJumlahDiproduksi] = useState('');
  const [jumlahReject, setJumlahReject] = useState('0');

  // Bagian 3: Pemakaian Material
  const [materials, setMaterials] = useState<MaterialRow[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [stok, setStok] = useState<MaterialOption[]>([]);


  // Lot bahan yang dipilih, per kode bahan (opsional)
  const [daftarLot, setDaftarLot] = useState<LotBahan[]>([]);
  const [lot, setLot] = useState<Record<string, string>>({});

  const [statusLot, setStatusLot] = useState<'memuat' | 'gagal' | 'siap'>('memuat');
  const { konfirmasi, dialogKonfirmasi } = useKonfirmasi();

  const muatLot = useCallback(async () => {
    setStatusLot('memuat');
    try {
      setDaftarLot(await apiFetch<LotBahan[]>('/bahan-baku/masuk'));
      setStatusLot('siap');
    } catch {
      setStatusLot('gagal');
    }
  }, []);

  useEffect(() => {
    void muatLot();
  }, [muatLot]);

  const loadFormOptions = useCallback(async () => {
    setOptionsLoading(true);
    setOptionsError(null);
    try {
      const [products, data] = await Promise.all([
        fetchProducts(),
        fetchDashboard(),
      ]);
      setProdukOptions(products);
      setKodeProduk((current) =>
        products.some((p) => p.kode_produk === current)
          ? current
          : (products[0]?.kode_produk ?? ''),
      );
      setStok([
        ...data.bahanBaku.map((item) => ({
          kode: item.kode,
          nama: item.nama,
          jenis: 'bahan' as const,
          sisa: item.sisa,
          satuan: item.satuan,
        })),
        ...data.kemasan.map((item) => ({
          kode: item.kode,
          nama: item.nama,
          jenis: 'kemasan' as const,
          sisa: item.sisa,
          satuan: item.satuan,
        })),
        ...data.label.map((item) => ({
          kode: item.kode,
          nama: item.nama,
          jenis: 'label' as const,
          sisa: item.sisa,
          satuan: item.satuan,
        })),
        ...data.perlengkapan.map((item) => ({
          kode: item.kode_perlengkapan,
          nama: item.nama_perlengkapan,
          jenis: 'perlengkapan' as const,
          sisa: item.sisa,
          satuan: item.satuan,
        })),
      ]);
    } catch (err: unknown) {
      setOptionsError(
        err instanceof Error
          ? err.message
          : 'Daftar produk atau material gagal dimuat.',
      );
    } finally {
      setOptionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFormOptions();
  }, [loadFormOptions]);

  useEffect(() => {
    if (!toastMessage) return;
    const timeout = window.setTimeout(() => setToastMessage(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [toastMessage]);

  const selectedProduk = useMemo(
    () =>
      produkOptions.find((p) => p.kode_produk === kodeProduk) ??
      produkOptions[0],
    [produkOptions, kodeProduk],
  );

  const [estimasiKodeBatch, setEstimasiKodeBatch] = useState('Memuat...');

  useEffect(() => {
    // Jawaban untuk tanggal lama diabaikan
    let berlaku = true;
    if (!tanggalProduksi) {
      setEstimasiKodeBatch('Isi tanggal dulu');
      return;
    }
    setEstimasiKodeBatch('Memuat...');
    fetchKodeBatchBerikutnya(tanggalProduksi)
      .then((hasil) => berlaku && setEstimasiKodeBatch(hasil.kode_batch))
      .catch(() => berlaku && setEstimasiKodeBatch('Belum bisa diperkirakan'));
    return () => {
      berlaku = false;
    };
  }, [tanggalProduksi]);

  const estimasiExpired = useMemo(() => {
    if (!selectedProduk) return '-';
    const expIso = addDaysIso(tanggalProduksi, selectedProduk.masa_simpan_hari);
    return expIso ? formatTanggalID(`${expIso}T00:00:00Z`) : '-';
  }, [tanggalProduksi, selectedProduk]);

  const templateAktif = selectedProduk?.template_material;
  const punyaTemplate = adaResep(kodeProduk, templateAktif);
  const otomatis = hitungMaterial(
    kodeProduk,
    Number(jumlahDiproduksi),
    Number(jumlahReject || 0),
    stok,
    templateAktif,
  );

  const bahanDipakai = [
    ...new Set([
      ...otomatis.baris.filter((m) => m.jenis === 'bahan').map((m) => m.kode),
      ...materials.filter((m) => m.jenis === 'bahan' && m.kode_material).map((m) => m.kode_material),
    ]),
  ];

  function addMaterialRow() {
    setMaterials((prev) => [
      ...prev,
      {
        jenis: 'bahan',
        kode_material: '',
        jumlah_terpakai: '',
        jumlah_rusak: '0',
      },
    ]);
  }

  function removeMaterialRow(index: number) {
    setMaterials((prev) => prev.filter((_, idx) => idx !== index));
  }

  function updateMaterialRow(
    index: number,
    field: keyof MaterialRow,
    value: string,
  ) {
    setMaterials((prev) =>
      prev.map((row, idx) =>
        idx === index
          ? // ganti jenis = pilihan barang dikosongkan
            { ...row, ...(field === 'jenis' ? { kode_material: '' } : {}), [field]: value }
          : row,
      ),
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!kodeProduk) {
      setError('Pilih varian produk terlebih dahulu.');
      return;
    }

    const diproduksiNum = Number(jumlahDiproduksi);
    const rejectNum = Number(jumlahReject || 0);
    if (!Number.isInteger(diproduksiNum) || diproduksiNum <= 0) {
      setError('Jumlah produk jadi harus berupa angka bulat lebih dari 0.');
      return;
    }
    if (!Number.isInteger(rejectNum) || rejectNum < 0) {
      setError('Jumlah reject tidak boleh negatif.');
      return;
    }

    if (otomatis.masalah.length > 0) {
      setError(otomatis.masalah.join(' '));
      return;
    }

    const setuju = await konfirmasi({
      judul: 'Simpan batch baru?',
      rincian: [
        ['Varian', selectedProduk?.nama_produk ?? kodeProduk],
        ['Tanggal produksi', formatTanggalID(`${tanggalProduksi}T00:00:00Z`)],
        ['Jumlah diproduksi', `${diproduksiNum} pcs`],
        ['Jumlah reject', `${rejectNum} pcs`],
        [
          'Baris material',
          otomatis.baris.length + materials.filter((m) => m.kode_material.trim()).length,
        ],
        ['Pelaksana', pelaksana.trim()],
      ],
      catatan:
        statusLot !== 'siap' && bahanDipakai.length > 0
          ? 'Daftar lot belum berhasil dimuat, jadi lot bahan tidak ikut dicatat.'
          : undefined,
    });
    if (!setuju) return;

    setSubmitting(true);

    try {
      const cleanedMaterial = materials
        .filter((m) => m.kode_material.trim() !== '')
        .map((m) => ({
          jenis: m.jenis,
          kode_material: m.kode_material.trim(),
          jumlah_terpakai: Number(m.jumlah_terpakai || 0),
          jumlah_rusak: Number(m.jumlah_rusak || 0),
        }));

      const created = await createBatch({
        tanggal_produksi: tanggalProduksi,
        kode_produk: kodeProduk,
        jumlah_diproduksi: diproduksiNum,
        jumlah_reject: rejectNum,
        pelaksana: pelaksana.trim(),
        catatan: catatan.trim() || null,
        material: [
          ...otomatis.baris.map((m) => ({ jenis: m.jenis, kode_material: m.kode, jumlah_terpakai: m.jumlah, jumlah_rusak: 0 })),
          ...cleanedMaterial,
        ].map((m) => ({
          ...m,
          id_bahan_masuk: m.jenis === 'bahan' && lot[m.kode_material] ? Number(lot[m.kode_material]) : null,
        })),
      });

      router.push(`/batches/${encodeURIComponent(created.kode_batch)}`);
    } catch (err) {
      // Penting: isian form TIDAK di-reset saat terjadi error
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan batch baru. Periksa kembali isian Anda.';
      setError(message);
      setToastMessage(message);
      setSubmitting(false);
    }
  }

  return (
    <AppShell allowedRoles={['ADMIN', 'OPERATOR', 'PENGURUS']}>
      {toastMessage && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed right-4 top-4 z-50 max-w-sm rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-medium text-rose-900 shadow-lg"
        >
          {toastMessage}
        </div>
      )}
      {dialogKonfirmasi}
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <Link
            href="/batches"
            className="inline-flex min-h-[44px] items-center text-base font-medium text-zinc-600 hover:text-zinc-900"
          >
            ← Kembali ke Batch Produksi
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            Catat Produksi Baru
          </h1>
          <p className="mt-1 text-base text-zinc-600">
            Isi info batch, hasil produksi, dan pemakaian material dalam satu
            layar.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="divide-y divide-zinc-200/80 rounded-3xl border border-zinc-200/80 bg-white"
        >
          {optionsError && (
            <div
              role="alert"
              className="rounded-t-3xl border-b border-rose-200 bg-rose-50 px-6 py-4 text-base text-rose-900"
            >
              <p className="font-semibold">
                Gagal memuat daftar produk dan stok material
              </p>
              <p className="mt-0.5 text-sm">{optionsError}</p>
              <button
                type="button"
                onClick={() => void loadFormOptions()}
                className="mt-3 inline-flex min-h-[40px] items-center rounded-full border border-rose-300 bg-white px-4 text-sm font-semibold text-rose-800 hover:bg-rose-100"
              >
                Coba lagi
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className={`${optionsError ? '' : 'rounded-t-3xl'} border-b border-rose-200 bg-rose-50 px-6 py-4 text-base text-rose-900`}
            >
              <p className="font-semibold">Batch belum tersimpan</p>
              <p className="mt-0.5">{error}</p>
            </div>
          )}

          {/* Bagian 1: Info Batch */}
          <section className="space-y-5 p-5 sm:p-8">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">
                1. Info Batch
              </h2>
              <p className="text-sm text-zinc-500">
                Kode batch dan tanggal expired dibuat otomatis oleh sistem.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="border-l-2 border-emerald-600 pl-4">
                <p className="text-sm text-zinc-500">Perkiraan Kode Batch</p>
                <p className="font-mono text-base font-semibold text-zinc-900">
                  {estimasiKodeBatch}
                </p>
              </div>
              <div className="border-l-2 border-emerald-600 pl-4">
                <p className="text-sm text-zinc-500">
                  Perkiraan Expired (
                  {selectedProduk ? `${selectedProduk.masa_simpan_hari} hari` : '-'})
                </p>
                <p className="text-base font-semibold text-zinc-900">
                  {estimasiExpired}
                </p>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="tanggal_produksi"
                  className="mb-1.5 block text-base font-medium text-zinc-900"
                >
                  Tanggal produksi
                </label>
                <input
                  id="tanggal_produksi"
                  type="date"
                  required
                  value={tanggalProduksi}
                  onChange={(e) => setTanggalProduksi(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="kode_produk"
                  className="mb-1.5 block text-base font-medium text-zinc-900"
                >
                  Varian produk
                </label>
                <select
                  id="kode_produk"
                  required
                  disabled={optionsLoading || produkOptions.length === 0}
                  value={kodeProduk}
                  onChange={(e) => setKodeProduk(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none disabled:bg-zinc-100 disabled:text-zinc-500"
                >
                  {optionsLoading ? (
                    <option value="">Memuat varian produk...</option>
                  ) : produkOptions.length === 0 ? (
                    <option value="">Belum ada varian produk</option>
                  ) : (
                    produkOptions.map((p) => (
                      <option key={p.kode_produk} value={p.kode_produk}>
                        {p.kode_produk} — {p.nama_produk}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="pelaksana"
                className="mb-1.5 block text-base font-medium text-zinc-900"
              >
                Pelaksana
              </label>
              <input
                id="pelaksana"
                type="text"
                required
                value={pelaksana}
                onChange={(e) => setPelaksana(e.target.value)}
                placeholder="Nama operator atau kelompok"
                className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="catatan"
                className="mb-1.5 block text-base font-medium text-zinc-900"
              >
                Catatan <span className="text-zinc-500">(opsional)</span>
              </label>
              <textarea
                id="catatan"
                rows={2}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Misal: suhu oven normal, tekstur renyah"
                className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </section>

          {/* Bagian 2: Hasil Produksi */}
          <section className="space-y-5 p-5 sm:p-8">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">
                2. Hasil Produksi
              </h2>
              <p className="text-sm text-zinc-500">
                Catat jumlah kemasan produk jadi dan produk yang reject/gagal.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="jumlah_diproduksi"
                  className="mb-1.5 block text-base font-medium text-zinc-900"
                >
                  Jumlah diproduksi (pcs)
                </label>
                <input
                  id="jumlah_diproduksi"
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={jumlahDiproduksi}
                  onChange={(e) => setJumlahDiproduksi(e.target.value)}
                  placeholder="Contoh: 100"
                  className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="jumlah_reject"
                  className="mb-1.5 block text-base font-medium text-zinc-900"
                >
                  Jumlah reject (pcs)
                </label>
                <input
                  id="jumlah_reject"
                  type="number"
                  min={0}
                  step={1}
                  value={jumlahReject}
                  onChange={(e) => setJumlahReject(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Bagian 3: Pemakaian Material */}
          <section className="space-y-5 p-5 sm:p-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold text-zinc-900">
                  3. Pemakaian Material
                </h2>
                <p className="text-sm text-zinc-500">
                  {punyaTemplate
                    ? 'Material dihitung otomatis dari template varian produk. Tambah material hanya jika ada tambahan di luar template.'
                    : 'Varian ini belum memiliki template material. Anda bisa tambah manual di sini atau atur templatenya di menu Produk.'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
                <Link
                  href="/produk"
                  className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-full border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 sm:px-5"
                >
                  Atur Template
                </Link>
                <button
                  type="button"
                  onClick={addMaterialRow}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50/50 px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50 sm:px-5"
                >
                  + Tambah material
                </button>
              </div>
            </div>

            {punyaTemplate && otomatis.baris.length === 0 && (
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 px-4 py-3 text-sm text-emerald-950">
                Template aktif untuk{' '}
                <strong>{selectedProduk?.nama_produk ?? kodeProduk}</strong>
                {templateAktif && templateAktif.length > 0
                  ? ` (${templateAktif.length} material)`
                  : ''}
                . Isi <strong>Jumlah diproduksi (pcs)</strong> di atas untuk melihat rincian otomatis pemakaian material.
              </div>
            )}

            {otomatis.baris.length > 0 && (
              <ul className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200">
                {otomatis.baris.map((m) => (
                  <li key={`${m.jenis}-${m.kode}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-zinc-600">
                        {m.jenis}
                      </span>
                      <span className="truncate font-medium text-zinc-800">{m.nama}</span>
                    </div>
                    <span className={`shrink-0 text-right font-semibold tabular-nums ${m.jumlah > m.sisa ? 'text-rose-700' : 'text-zinc-900'}`}>
                      {m.jumlah} {m.satuan}
                      <span className="ml-1 font-normal text-zinc-500">(sisa {m.sisa})</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {bahanDipakai.length > 0 && (
              <div className="space-y-3 rounded-2xl border border-zinc-200 p-4">
                <p className="text-sm font-medium text-zinc-700">Lot bahan (opsional)</p>
                {statusLot === 'gagal' && (
                  <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
                    <p>Daftar lot gagal dimuat. Ini bukan berarti lotnya tidak ada.</p>
                    <button
                      type="button"
                      onClick={() => void muatLot()}
                      className="mt-2 inline-flex min-h-[40px] items-center rounded-full border border-rose-300 bg-white px-4 font-semibold text-rose-800 hover:bg-rose-100"
                    >
                      Muat ulang lot
                    </button>
                  </div>
                )}
                {bahanDipakai.map((kode) => {
                  const pilihan = daftarLot.filter((l) => l.kode_bahan === kode);
                  return (
                    <label key={kode} className="block text-sm text-zinc-700">
                      {stok.find((s) => s.jenis === 'bahan' && s.kode === kode)?.nama ?? kode}
                      <select
                        value={lot[kode] ?? ''}
                        disabled={statusLot !== 'siap'}
                        onChange={(e) => setLot((prev) => ({ ...prev, [kode]: e.target.value }))}
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
                      >
                        <option value="">
                          {statusLot === 'memuat'
                            ? 'Memuat lot...'
                            : statusLot === 'gagal'
                              ? 'Lot gagal dimuat'
                              : 'Tidak dicatat'}
                        </option>
                        {pilihan.map((l) => (
                          <option key={l.id} value={l.id}>
                            {formatTanggalID(l.tanggal)} · {l.no_lot || l.sumber}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
              </div>
            )}
            {otomatis.masalah.length > 0 && (
              <ul role="alert" className="space-y-1 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
                {otomatis.masalah.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}

            {punyaTemplate && materials.length === 0 ? null : materials.length === 0 ? (
              <p className="border-t border-dashed border-zinc-200 pt-4 text-base text-zinc-500">
                Belum ada material ditambahkan. Anda tetap bisa menyimpan batch
                tanpa rincian material.
              </p>
            ) : (
              <div className="divide-y divide-zinc-200/80 border-t border-zinc-200/80">
                {materials.map((row, index) => (
                  <div key={index} className="space-y-4 py-5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-zinc-700">
                        Baris material {index + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeMaterialRow(index)}
                        className="inline-flex min-h-[44px] items-center px-2 text-base font-medium text-rose-700 hover:underline"
                      >
                        Hapus
                      </button>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-zinc-700">
                          Jenis
                        </label>
                        <select
                          value={row.jenis}
                          onChange={(e) =>
                            updateMaterialRow(index, 'jenis', e.target.value)
                          }
                          className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
                        >
                          {JENIS_MATERIAL_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-zinc-700">
                          Kode dan nama material
                        </label>
                        <select
                          required
                          value={row.kode_material}
                          onChange={(e) =>
                            updateMaterialRow(
                              index,
                              'kode_material',
                              e.target.value,
                            )
                          }
                          className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
                        >
                          <option value="">Pilih {row.jenis}</option>
                          {stok
                            .filter((item) => item.jenis === row.jenis)
                            .map((item) => (
                              <option
                                key={item.kode}
                                value={item.kode}
                                disabled={item.sisa <= 0}
                              >
                                {item.kode} — {item.nama} (
                                {item.sisa <= 0
                                  ? 'Habis'
                                  : `sisa ${item.sisa} ${item.satuan}`}
                                )
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-zinc-700">
                          Jumlah terpakai
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          required
                          value={row.jumlah_terpakai}
                          onChange={(e) =>
                            updateMaterialRow(
                              index,
                              'jumlah_terpakai',
                              e.target.value,
                            )
                          }
                          placeholder="0"
                          className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-zinc-700">
                          Jumlah rusak
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={row.jumlah_rusak}
                          onChange={(e) =>
                            updateMaterialRow(
                              index,
                              'jumlah_rusak',
                              e.target.value,
                            )
                          }
                          className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Aksi bawah */}
          <div className="flex flex-col-reverse gap-3 p-6 sm:flex-row sm:justify-end sm:px-8">
            <Link
              href="/batches"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-zinc-300 bg-white px-6 text-base font-medium text-zinc-900 transition hover:bg-zinc-50 sm:w-auto"
            >
              Batal
            </Link>
            <button
              type="submit"
              disabled={
                submitting ||
                optionsLoading ||
                !kodeProduk ||
                otomatis.masalah.length > 0
              }
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-base font-semibold text-white transition hover:bg-[#104A31] disabled:opacity-60 sm:w-auto"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Batch'}
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}