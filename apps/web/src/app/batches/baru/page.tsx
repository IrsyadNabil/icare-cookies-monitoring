'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { createBatchSchema } from '@cookies/shared';
import { useRouter } from 'next/navigation';
import { useKonfirmasi } from '@/components/Konfirmasi';
import { AppShell } from '@/components/AppShell';
import { fetchBahanBakuMonitoring } from '@/features/bahan-baku/api';
import { fetchDashboard } from '@/lib/api';
import {
  createBatch,
  createBatches,
  type CreateBatchPayload,
  fetchKodeBatchBerikutnya,
  fetchProducts,
  formatTanggalID,
  type JenisMaterial,
  type MasterProduk,
} from '@/lib/batches';
import { hitungVarian, VarianCard, varianBaru, type Varian } from './VarianCard';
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
  stokLayakPakai?: number;
  stokKedaluwarsa?: number;
  satuan: string;
  ukuran?: string;
}

export default function NewBatchPage() {
  const router = useRouter();
  const [produkOptions, setProdukOptions] = useState<MasterProduk[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  // Bagian 1: Info Batch
  const [tanggalProduksi, setTanggalProduksi] = useState(getTodayJakartaIso);
  const [pelaksana, setPelaksana] = useState('KWT Dahlia Indah');
  const [catatan, setCatatan] = useState('');

  const [varian, setVarian] = useState<Varian[]>([varianBaru(1)]);

  // Bagian 3: Pemakaian Material
  const [materials, setMaterials] = useState<MaterialRow[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [stok, setStok] = useState<MaterialOption[]>([]);


  const { konfirmasi, dialogKonfirmasi } = useKonfirmasi();

  const loadFormOptions = useCallback(async () => {
    setOptionsLoading(true);
    setOptionsError(null);
    try {
      const [products, data, bahanMon] = await Promise.all([
        fetchProducts(),
        fetchDashboard(),
        fetchBahanBakuMonitoring().catch(() => null),
      ]);
      const bahanInfoMap = new Map(
        (bahanMon?.items ?? []).map((b) => [b.kode_bahan, b]),
      );
      setProdukOptions(products);
      setVarian((prev) =>
        prev.map((v, i) =>
          v.kodeProduk ? v : { ...v, kodeProduk: products[i]?.kode_produk ?? '' },
        ),
      );
      setStok([
        ...data.bahanBaku.map((item) => {
          const info = bahanInfoMap.get(item.kode);
          return {
            kode: item.kode,
            nama: item.nama,
            jenis: 'bahan' as const,
            sisa: item.sisa,
            stokLayakPakai: info?.stok_layak_pakai ?? item.sisa,
            stokKedaluwarsa: info?.stok_kedaluwarsa ?? 0,
            satuan: item.satuan,
          };
        }),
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
          ukuran: item.ukuran,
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

  const hasil = varian.map((v) => hitungVarian(v, stok, produkOptions));

  // Bahan dijumlahkan dari semua varian; perlengkapan cukup sekali
  const gabung = new Map<string, (typeof hasil)[number]['bahan'][number]>();
  for (const m of hasil.flatMap((h) => h.bahan)) {
    gabung.set(m.kode, { ...m, jumlah: Math.round(((gabung.get(m.kode)?.jumlah ?? 0) + m.jumlah) * 100) / 100 });
  }
  const perlengkapan = new Map<string, number>();
  for (const t of hasil.flatMap((h) => h.perlengkapan)) {
    perlengkapan.set(t.kode_material, Math.max(perlengkapan.get(t.kode_material) ?? 0, Number(t.jumlah_per_pcs)));
  }
  const masalah = new Set(hasil.flatMap((h) => h.masalah));
  const baris = [...gabung.values()];
  for (const m of baris) {
    if (m.jumlah > (m.stokLayakPakai ?? m.sisa)) {
      masalah.add(`${m.nama} kurang: perlu ${m.jumlah} ${m.satuan}, layak pakai ${m.stokLayakPakai ?? m.sisa}.`);
    }
  }
  for (const [kode, jumlah] of perlengkapan) {
    const item = stok.find((s) => s.jenis === 'perlengkapan' && s.kode === kode);
    if (!item) masalah.add(`Perlengkapan ${kode} pada template belum ada di master stok.`);
    else {
      baris.push({ ...item, jumlah });
      if (jumlah > item.sisa) masalah.add(`${item.nama} kurang: perlu ${jumlah}, sisa ${item.sisa}.`);
    }
  }
  const otomatis = { baris, masalah: [...masalah] };

  function addMaterialRow() {
    setMaterials((prev) => [
      ...prev,
      {
        jenis: 'perlengkapan',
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

    for (const [i, v] of varian.entries()) {
      const h = hasil[i];
      const nama = varian.length > 1 ? `Resep ${i + 1}` : 'Resep';
      const total = Number(v.total);
      const reject = Number(v.reject || 0);
      const filledRows = h.kemasan.filter((r) => r.kode && r.jumlahNum > 0);
      const anyHalfFilled = h.kemasan.some(
        (r) =>
          (r.kode && (!Number.isInteger(r.jumlahNum) || r.jumlahNum <= 0 || r.pcs === null)) ||
          (!r.kode && r.jumlahNum > 0),
      );
      const seenKeys = new Set<string>();
      let duplicateKemasan = false;
      for (const r of filledRows) {
        const key = `${r.kodeProduk}:${r.suffix ?? r.kode}`;
        if (seenKeys.has(key)) duplicateKemasan = true;
        seenKeys.add(key);
      }

      let pesan = '';
      if (!v.kodeProduk) pesan = 'pilih resep / varian acuan.';
      else if (!(Number(v.resep) > 0)) pesan = 'jumlah resep harus lebih dari 0.';
      else if (!Number.isInteger(total) || !Number.isInteger(reject) || reject < 0)
        pesan = 'cookies dan reject harus angka bulat.';
      else if (h.bagus <= 0) pesan = 'reject harus lebih kecil dari estimasi cookies.';
      else if (filledRows.length === 0)
        pesan = 'isi minimal satu ukuran kemasan dan jumlahnya.';
      else if (anyHalfFilled)
        pesan = 'lengkapi ukuran & jumlah kemasan (bilangan bulat > 0), dan pastikan berat kemasan sudah diisi.';
      else if (filledRows.some((r) => !r.kodeProduk))
        pesan = 'pilih varian produk jadi pada setiap baris kemasan.';
      else if (duplicateKemasan)
        pesan = 'ukuran kemasan & varian produk yang sama tidak boleh ganda — gabungkan jumlahnya ke satu baris.';
      else if (h.sisa < 0) pesan = `cookies kurang ${-h.sisa} pcs untuk kemasan yang dipilih.`;
      if (pesan) {
        setError(`${nama}: ${pesan}`);
        return;
      }
    }

    // Stok kemasan & label dicek dari total semua baris
    const butuhKemasanTotal = new Map<string, number>();
    for (const h of hasil) {
      for (const r of h.kemasan.filter((x) => x.kode && x.jumlahNum > 0)) {
        butuhKemasanTotal.set(
          `kemasan:${r.kode}`,
          (butuhKemasanTotal.get(`kemasan:${r.kode}`) ?? 0) + r.jumlahNum,
        );
        if (r.label) {
          butuhKemasanTotal.set(
            `label:${r.label}`,
            (butuhKemasanTotal.get(`label:${r.label}`) ?? 0) + r.jumlahNum,
          );
        }
      }
    }
    for (const item of stok) {
      const total = butuhKemasanTotal.get(`${item.jenis}:${item.kode}`) ?? 0;
      if (total > item.sisa) {
        setError(`Stok ${item.nama} tidak cukup: butuh ${total}, sisa ${item.sisa}.`);
        return;
      }
    }
    if (otomatis.masalah.length > 0) {
      setError(otomatis.masalah.join(' '));
      return;
    }

    const manualErrors: string[] = [];
    for (const row of materials) {
      if (!row.kode_material.trim()) continue;
      const opt = stok.find(
        (s) => s.jenis === row.jenis && s.kode === row.kode_material,
      );
      if (!opt) continue;
      const totalPakai = Number(row.jumlah_terpakai || 0) + Number(row.jumlah_rusak || 0);
      const sisaLayak = opt.stokLayakPakai ?? opt.sisa;
      const expiredQty = opt.stokKedaluwarsa ?? 0;
      if (row.jenis === 'bahan' && expiredQty > 0 && sisaLayak <= 0) {
        manualErrors.push(
          `${opt.nama} sudah kedaluwarsa (${expiredQty} ${opt.satuan}) dan tidak boleh dipakai untuk produksi.`,
        );
      } else if (totalPakai > sisaLayak) {
        manualErrors.push(
          expiredQty > 0
            ? `${opt.nama} layak pakai tidak cukup: butuh ${totalPakai} ${opt.satuan}, layak pakai ${sisaLayak} ${opt.satuan} (${expiredQty} ${opt.satuan} sudah kedaluwarsa).`
            : `Stok ${opt.nama} tidak cukup: butuh ${totalPakai} ${opt.satuan}, sisa ${opt.sisa} ${opt.satuan}.`,
        );
      }
    }
    if (manualErrors.length > 0) {
      setError(manualErrors.join(' '));
      return;
    }

    const payloads: CreateBatchPayload[] = [];
    const konfirmasiRincian: [string, string][] = [];

    for (const [i, v] of varian.entries()) {
      const h = hasil[i];
      const filledRows = h.kemasan.filter((r) => r.kode && r.jumlahNum > 0);
      const totalKemasan = filledRows.reduce((sum, r) => sum + r.jumlahNum, 0);

      const kemasanAgg = new Map<string, number>();
      const labelAgg = new Map<string, number>();
      for (const r of filledRows) {
        kemasanAgg.set(r.kode, (kemasanAgg.get(r.kode) ?? 0) + r.jumlahNum);
        if (r.label) {
          labelAgg.set(r.label, (labelAgg.get(r.label) ?? 0) + r.jumlahNum);
        }
      }

      const ringkasanResep = `[${v.resep} resep · ${v.total} pcs · reject ${v.reject || 0} pcs]`;
      const catatanGabung = [ringkasanResep, catatan.trim()]
        .filter(Boolean)
        .join(' ')
        .slice(0, 500);

      const material = [
        ...h.bahan.map((m) => ({
          jenis: m.jenis as JenisMaterial,
          kode_material: m.kode,
          jumlah_terpakai: m.jumlah,
          jumlah_rusak: 0,
        })),
        ...[...kemasanAgg].map(([kode, jumlah]) => ({
          jenis: 'kemasan' as JenisMaterial,
          kode_material: kode,
          jumlah_terpakai: jumlah,
          jumlah_rusak: 0,
        })),
        ...[...labelAgg].map(([kode, jumlah]) => ({
          jenis: 'label' as JenisMaterial,
          kode_material: kode,
          jumlah_terpakai: jumlah,
          jumlah_rusak: 0,
        })),
        // Perlengkapan & material tambahan dicatat sekali pada batch pertama
        ...(i === 0
          ? [
              ...otomatis.baris
                .filter((m) => m.jenis === 'perlengkapan')
                .map((m) => ({
                  jenis: m.jenis as JenisMaterial,
                  kode_material: m.kode,
                  jumlah_terpakai: m.jumlah,
                  jumlah_rusak: 0,
                })),
              ...materials
                .filter((m) => m.kode_material.trim() !== '')
                .map((m) => ({
                  jenis: m.jenis,
                  kode_material: m.kode_material.trim(),
                  jumlah_terpakai: Number(m.jumlah_terpakai || 0),
                  jumlah_rusak: Number(m.jumlah_rusak || 0),
                })),
            ]
          : []),
      ];
      const cek = createBatchSchema.shape.material.safeParse(material);
      if (!cek.success) {
        setError(`Resep ${i + 1}: ${cek.error.issues[0].message}`);
        return;
      }

      payloads.push({
        tanggal_produksi: tanggalProduksi,
        kode_produk: filledRows[0].kodeProduk || v.kodeProduk,
        jumlah_diproduksi: totalKemasan,
        jumlah_reject: 0,
        pelaksana: pelaksana.trim(),
        catatan: catatanGabung || null,
        satuan_hasil: 'kemasan',
        hasil_kemasan: filledRows.map((r) => ({
          kode_produk: r.kodeProduk,
          kode_kemasan: r.kode,
          jumlah_kemasan: r.jumlahNum,
        })),
        material,
      });

      for (const r of filledRows) {
        konfirmasiRincian.push([
          r.matchedProduk?.nama_produk ?? r.kodeProduk,
          `${r.jumlahNum} kemasan (${r.totalPcs} pcs)`,
        ]);
      }
    }

    const setuju = await konfirmasi({
      judul: 'Simpan batch baru?',
      rincian: [
        ['Tanggal produksi', formatTanggalID(`${tanggalProduksi}T00:00:00Z`)],
        ...konfirmasiRincian,
        ['Pelaksana', pelaksana.trim()],
      ],
    });
    if (!setuju) return;

    setSubmitting(true);

    try {
      if (payloads.length > 1) {
        await createBatches(payloads);
        router.push('/batches');
      } else {
        const created = await createBatch(payloads[0]);
        router.push(`/batches/${encodeURIComponent(created.kode_batch)}`);
      }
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
            Isi info batch, hasil produksi, dan perlengkapan dalam satu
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
                Kode batch dan tanggal kedaluwarsa dibuat otomatis oleh sistem.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="border-l-2 border-emerald-600 pl-4">
                <p className="text-sm text-zinc-500">Perkiraan Kode Batch</p>
                <p className="font-mono text-base font-semibold text-zinc-900">
                  {estimasiKodeBatch}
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

          <section className="space-y-5 p-5 sm:p-8">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">2. Hasil Produksi &amp; Pengemasan</h2>
              <p className="text-sm text-zinc-500">1 resep sekitar 70 pcs (1 pcs = 10 g). Satu batch bebas dibagi ke beberapa ukuran kemasan (mis. 250 g dan 500 g) di dalam kode batch yang sama.</p>
            </div>
            {varian.map((v, i) => (
              <VarianCard
                key={v.id}
                nomor={i + 1}
                banyakKartu={varian.length}
                varian={v}
                hasil={hasil[i]}
                produkOptions={produkOptions}
                terpakai={varian.filter((x) => x.id !== v.id).map((x) => x.kodeProduk)}
                stok={stok}
                tanggal={tanggalProduksi}
                estimasiKodeBatch={estimasiKodeBatch}
                onChange={(ubahan) => setVarian((prev) => prev.map((x) => (x.id === v.id ? { ...x, ...ubahan } : x)))}
                onHapus={varian.length > 1 ? () => setVarian((prev) => prev.filter((x) => x.id !== v.id)) : undefined}
              />
            ))}
            {varian.length < produkOptions.length && (
              <button
                type="button"
                onClick={() =>
                  setVarian((prev) => [
                    ...prev,
                    varianBaru(
                      Math.max(...prev.map((x) => x.id)) + 1,
                      produkOptions.find((p) => !prev.some((x) => x.kodeProduk === p.kode_produk))?.kode_produk,
                    ),
                  ])
                }
                className="min-h-[44px] w-full cursor-pointer rounded-full border border-emerald-600 px-6 font-semibold text-[#155E3E] transition hover:bg-emerald-50"
              >
                + Tambah resep acuan lain
              </button>
            )}
          </section>

          {/* Bagian 3: Perlengkapan */}
          <section className="space-y-4 p-5 sm:p-8">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">3. Perlengkapan</h2>
              <p className="text-sm text-zinc-500">Dipakai sekali untuk satu produksi.</p>
            </div>

            {otomatis.baris.some((m) => m.jenis === 'perlengkapan') && (
              <ul className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200">
                {otomatis.baris
                  .filter((m) => m.jenis === 'perlengkapan')
                  .map((m) => (
                    <li key={m.kode} className="flex justify-between gap-3 px-4 py-2.5 text-sm">
                      <span className="font-medium text-zinc-800">{m.nama}</span>
                      <span className="font-semibold tabular-nums">
                        {m.jumlah} {m.satuan} <span className="font-normal text-zinc-500">(sisa {m.sisa})</span>
                      </span>
                    </li>
                  ))}
              </ul>
            )}

            {materials.map((row, index) => (
              <div key={index} className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
                <label className="block text-sm text-zinc-700">
                  Perlengkapan
                  <select
                    required
                    value={row.kode_material}
                    onChange={(e) => updateMaterialRow(index, 'kode_material', e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900"
                  >
                    <option value="">Pilih perlengkapan</option>
                    {stok
                      .filter((item) => item.jenis === 'perlengkapan')
                      .map((item) => (
                        <option key={item.kode} value={item.kode} disabled={item.sisa <= 0}>
                          {item.nama} (sisa {item.sisa} {item.satuan})
                        </option>
                      ))}
                  </select>
                </label>
                {(['jumlah_terpakai', 'jumlah_rusak'] as const).map((field) => (
                  <label key={field} className="block text-sm text-zinc-700">
                    {field === 'jumlah_terpakai' ? 'Terpakai' : 'Rusak'}
                    <input
                      type="number"
                      step="0.01"
                      min={field === 'jumlah_terpakai' ? 0.01 : 0}
                      required={field === 'jumlah_terpakai'}
                      value={row[field]}
                      onChange={(e) => updateMaterialRow(index, field, e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900"
                    />
                  </label>
                ))}
                <button type="button" onClick={() => removeMaterialRow(index)} className="min-h-[44px] text-sm text-rose-700 hover:underline">
                  Hapus
                </button>
              </div>
            ))}

            <button type="button" onClick={addMaterialRow} className="min-h-[44px] text-sm font-semibold text-[#155E3E]">
              + Tambah perlengkapan
            </button>

            {/* Termasuk kekurangan bahan dari resep, supaya alasan tombol Simpan mati tetap terlihat */}
            {otomatis.masalah.length > 0 && (
              <ul role="alert" className="space-y-1 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
                {otomatis.masalah.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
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
                otomatis.masalah.length > 0
              }
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-base font-semibold text-white transition hover:bg-[#104A31] disabled:opacity-60 sm:w-auto"
            >
              {submitting ? 'Menyimpan...' : varian.length > 1 ? `Simpan ${varian.length} Batch` : 'Simpan Batch'}
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}