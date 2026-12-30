'use client';

import { apiFetch } from '@/lib/api-client';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createBatchSchema, gramDariNama, pcsPerKemasan, PCS_PER_RESEP } from '@cookies/shared';
import { useRouter } from 'next/navigation';
import { useKonfirmasi } from '@/components/Konfirmasi';
import { AppShell } from '@/components/AppShell';
import { useSessionQuery } from '@/features/auth';
import { fetchBahanBakuMonitoring } from '@/features/bahan-baku/api';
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
  stokLayakPakai?: number;
  stokKedaluwarsa?: number;
  satuan: string;
}
interface LotBahan {
  id: number;
  tanggal: string;
  kode_bahan: string;
  nama_bahan: string;
  sumber: string;
  no_lot: string | null;
  tgl_kedaluwarsa: string | null;
}

export default function NewBatchPage() {
  const router = useRouter();
  const { data: user } = useSessionQuery();
  const isAdmin = user?.peran === 'ADMIN';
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
  const [jumlahResep, setJumlahResep] = useState('1');
  const [isiKemasan, setIsiKemasan] = useState<
    { kode: string; jumlah: string; label: string | null }[]
  >([{ kode: '', jumlah: '', label: null }]);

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
      const [products, data, bahanMon] = await Promise.all([
        fetchProducts(),
        fetchDashboard(),
        fetchBahanBakuMonitoring().catch(() => null),
      ]);
      const bahanInfoMap = new Map(
        (bahanMon?.items ?? []).map((b) => [b.kode_bahan, b]),
      );
      setProdukOptions(products);
      setKodeProduk((current) =>
        products.some((p) => p.kode_produk === current)
          ? current
          : (products[0]?.kode_produk ?? ''),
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
  // Template bahan & perlengkapan dibaca sebagai takaran per 1 resep.
  // Kemasan & label dipilih sendiri di bagian Kemasan.
  const templateResep = templateAktif?.filter(
    (t) => t.jenis === 'bahan' || t.jenis === 'perlengkapan',
  );
  const punyaTemplate = adaResep(kodeProduk, templateResep);
  const hasilHitung = hitungMaterial(
    kodeProduk,
    Number(jumlahResep),
    0,
    stok,
    templateResep,
  );
  const otomatis = {
    baris: hasilHitung.baris.filter((m) => m.jenis !== 'kemasan' && m.jenis !== 'label'),
    masalah: hasilHitung.masalah.filter((m) => !/^Stok (kemasan|label) /.test(m)),
  };

  const stokKemasan = stok.filter((s) => s.jenis === 'kemasan');
  const stokLabel = stok.filter((s) => s.jenis === 'label');
  const barisKemasan = isiKemasan.map((row) => {
    const item = stokKemasan.find((s) => s.kode === row.kode);
    const gram = item ? gramDariNama(item.nama) : null;
    // Label yang ukurannya sama dipilih otomatis, tetap bisa diganti
    const labelCocok = stokLabel.find(
      (l) => gram !== null && gramDariNama(l.nama) === gram,
    );
    return {
      ...row,
      label: row.label ?? labelCocok?.kode ?? '',
      pcs: item ? pcsPerKemasan(item.nama) : null,
      jumlahNum: Number(row.jumlah || 0),
      item,
    };
  });
  const pcsBagus = Number(jumlahDiproduksi || 0) - Number(jumlahReject || 0);
  const pcsDikemas = barisKemasan.reduce((t, r) => t + (r.pcs ?? 0) * r.jumlahNum, 0);
  const sisaPcs = pcsBagus - pcsDikemas;

  function ubahKemasan(index: number, ubahan: Partial<(typeof isiKemasan)[number]>) {
    setIsiKemasan((prev) => prev.map((r, i) => (i === index ? { ...r, ...ubahan } : r)));
  }

  const bahanDipakai = [
    ...new Set([
      ...otomatis.baris.filter((m) => m.jenis === 'bahan').map((m) => m.kode),
      ...materials.filter((m) => m.jenis === 'bahan' && m.kode_material).map((m) => m.kode_material),
    ]),
  ];

  const expiredBahanDiGudang = useMemo(() => {
    const templateCodes = new Set(
      (templateAktif ?? [])
        .filter((t) => t.jenis === 'bahan')
        .map((t) => t.kode_material),
    );
    return stok
      .filter((s) => s.jenis === 'bahan' && (s.stokKedaluwarsa ?? 0) > 0)
      .sort((a, b) => {
        const aInTpl = templateCodes.has(a.kode) ? 0 : 1;
        const bInTpl = templateCodes.has(b.kode) ? 0 : 1;
        if (aInTpl !== bInTpl) return aInTpl - bInTpl;
        return a.nama.localeCompare(b.nama);
      });
  }, [stok, templateAktif]);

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
    if (!(Number(jumlahResep) > 0)) {
      setError('Jumlah resep harus lebih dari 0.');
      return;
    }
    if (!Number.isInteger(diproduksiNum) || diproduksiNum <= 0) {
      setError('Jumlah produk jadi harus berupa angka bulat lebih dari 0.');
      return;
    }
    if (!Number.isInteger(rejectNum) || rejectNum < 0) {
      setError('Jumlah reject tidak boleh negatif.');
      return;
    }

    const jadiNum = diproduksiNum - rejectNum;
    if (jadiNum <= 0) {
      setError('Reject harus lebih kecil dari total cookies.');
      return;
    }
    const dipilih = barisKemasan.filter((r) => r.kode);
    for (const r of dipilih) {
      if (r.pcs === null) {
        setError(`Berat ${r.item?.nama ?? r.kode} belum diisi. Lengkapi di menu Kemasan & Label.`);
        return;
      }
      if (!Number.isInteger(r.jumlahNum) || r.jumlahNum <= 0) {
        setError('Jumlah kemasan harus angka bulat lebih dari 0.');
        return;
      }
    }
    if (sisaPcs < 0) {
      setError(`Cookies kurang ${-sisaPcs} pcs untuk kemasan yang dipilih.`);
      return;
    }
    const dibutuhkan = new Map<string, number>();
    for (const r of dipilih) {
      for (const kunci of [`kemasan:${r.kode}`, ...(r.label ? [`label:${r.label}`] : [])]) {
        dibutuhkan.set(kunci, (dibutuhkan.get(kunci) ?? 0) + r.jumlahNum);
      }
    }
    for (const [kunci, jumlah] of dibutuhkan) {
      const barang = stok.find((s) => `${s.jenis}:${s.kode}` === kunci);
      if (barang && jumlah > barang.sisa) {
        setError(`Stok ${barang.nama} tidak cukup: butuh ${jumlah}, sisa ${barang.sisa}.`);
        return;
      }
    }

    if (otomatis.masalah.length > 0) {
      setError(otomatis.masalah.join(' '));
      return;
    }

    const todayIso = getTodayJakartaIso();
    for (const kode of bahanDipakai) {
      const lotId = lot[kode];
      if (!lotId) continue;
      const chosenLot = daftarLot.find((l) => String(l.id) === lotId);
      if (chosenLot?.tgl_kedaluwarsa && chosenLot.tgl_kedaluwarsa <= todayIso) {
        setError(
          `Lot bahan ${chosenLot.nama_bahan} (${chosenLot.no_lot ?? `#${chosenLot.id}`}) sudah kedaluwarsa (${formatTanggalID(chosenLot.tgl_kedaluwarsa)}) dan tidak boleh dipakai untuk produksi.`,
        );
        return;
      }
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

    const material = [
      ...otomatis.baris.map((m) => ({
        jenis: m.jenis,
        kode_material: m.kode,
        jumlah_terpakai: m.jumlah,
        jumlah_rusak: 0,
      })),
      ...[...dibutuhkan].map(([kunci, jumlah]) => {
        const [jenis, kode] = kunci.split(':');
        return {
          jenis: jenis as JenisMaterial,
          kode_material: kode,
          jumlah_terpakai: jumlah,
          jumlah_rusak: 0,
        };
      }),
      ...materials
        .filter((m) => m.kode_material.trim() !== '')
        .map((m) => ({
          jenis: m.jenis,
          kode_material: m.kode_material.trim(),
          jumlah_terpakai: Number(m.jumlah_terpakai || 0),
          jumlah_rusak: Number(m.jumlah_rusak || 0),
        })),
    ].map((m) => ({
      ...m,
      id_bahan_masuk:
        m.jenis === 'bahan' && lot[m.kode_material]
          ? Number(lot[m.kode_material])
          : null,
    }));
    const cekMaterial = createBatchSchema.shape.material.safeParse(material);
    if (!cekMaterial.success) {
      setError(cekMaterial.error.issues[0].message);
      return;
    }

    const bahanDipakaiAdaExpired = bahanDipakai.some((kode) => {
      const info = stok.find((s) => s.jenis === 'bahan' && s.kode === kode);
      return (info?.stokKedaluwarsa ?? 0) > 0;
    });
    const catatanKonfirmasi = [
      statusLot !== 'siap' && bahanDipakai.length > 0
        ? 'Daftar lot belum berhasil dimuat, jadi lot bahan tidak ikut dicatat.'
        : null,
      bahanDipakaiAdaExpired
        ? 'Sebagian bahan yang dipakai masih memiliki stok kedaluwarsa di gudang. Pastikan operator hanya mengambil stok baru yang masih bagus.'
        : null,
    ]
      .filter(Boolean)
      .join(' ');

    const setuju = await konfirmasi({
      judul: 'Simpan batch baru?',
      rincian: [
        ['Varian', selectedProduk?.nama_produk ?? kodeProduk],
        ['Tanggal produksi', formatTanggalID(`${tanggalProduksi}T00:00:00Z`)],
        ['Total cookies', `${diproduksiNum} pcs`],
        ['Jumlah reject', `${rejectNum} pcs`],
        ['Produk jadi', `${jadiNum} pcs`],
        ['Sisa belum dikemas', `${sisaPcs} pcs`],
        [
          'Baris material',
          material.length,
        ],
        ['Pelaksana', pelaksana.trim()],
      ],
      catatan: catatanKonfirmasi || undefined,
    });
    if (!setuju) return;

    setSubmitting(true);

    try {
      const created = await createBatch({
        tanggal_produksi: tanggalProduksi,
        kode_produk: kodeProduk,
        jumlah_diproduksi: jadiNum,
        jumlah_reject: rejectNum,
        pelaksana: pelaksana.trim(),
        catatan: catatan.trim() || null,
        material,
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
              <div className="border-l-2 border-emerald-600 pl-4">
                <p className="text-sm text-zinc-500">
                  Perkiraan Tanggal Kedaluwarsa (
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
                1 resep sekitar {PCS_PER_RESEP} pcs (1 pcs = 10 g). Isi total cookies yang jadi, termasuk yang reject.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="jumlah_resep" className="mb-1.5 block text-base font-medium text-zinc-900">
                  Jumlah resep
                </label>
                <input
                  id="jumlah_resep"
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={jumlahResep}
                  onChange={(e) => {
                    setJumlahResep(e.target.value);
                    setJumlahDiproduksi(String(Number(e.target.value) * PCS_PER_RESEP || ''));
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="jumlah_diproduksi"
                  className="mb-1.5 block text-base font-medium text-zinc-900"
                >
                  Total cookies (pcs)
                </label>
                <input
                  id="jumlah_diproduksi"
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={jumlahDiproduksi}
                  onChange={(e) => setJumlahDiproduksi(e.target.value)}
                  placeholder="Contoh: 70"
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
                    : isAdmin
                      ? 'Varian ini belum memiliki template material. Anda bisa tambah manual di sini atau atur templatenya di menu Produk.'
                      : 'Varian ini belum memiliki template material. Tambahkan pemakaian material secara manual di sini atau hubungi Admin untuk mengatur template.'}
                </p>
              </div>
              <div
                className={
                  isAdmin
                    ? 'grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center'
                    : 'flex sm:shrink-0 sm:items-center'
                }
              >
                {isAdmin && (
                  <Link
                    href="/produk"
                    className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-full border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 sm:px-5"
                  >
                    Atur Template
                  </Link>
                )}
                <button
                  type="button"
                  onClick={addMaterialRow}
                  className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50/50 px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50 sm:w-auto sm:px-5"
                >
                  + Tambah material
                </button>
              </div>
            </div>

            {expiredBahanDiGudang.length > 0 && (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-bold text-rose-900">
                    Peringatan: masih ada stok bahan kedaluwarsa di gudang
                  </p>
                  <ul className="space-y-0.5 text-xs text-rose-800">
                    {expiredBahanDiGudang.map((item) => (
                      <li key={item.kode}>
                        <strong>{item.nama}</strong> ({item.kode}):{' '}
                        <span className="font-semibold">
                          {item.stokKedaluwarsa} {item.satuan} kedaluwarsa
                        </span>{' '}
                        · {item.stokLayakPakai ?? item.sisa} {item.satuan} layak
                        pakai — pisahkan agar tidak tercampur stok bagus.
                      </li>
                    ))}
                  </ul>
                </div>
                <Link
                  href="/bahan-baku"
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-rose-700 px-4 text-xs font-semibold text-white transition hover:bg-rose-800"
                >
                  Pisahkan / Buang di Bahan Baku
                </Link>
              </div>
            )}

            {punyaTemplate && otomatis.baris.length === 0 && (
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 px-4 py-3 text-sm text-emerald-950">
                Template aktif untuk{' '}
                <strong>{selectedProduk?.nama_produk ?? kodeProduk}</strong>
                {templateAktif && templateAktif.length > 0
                  ? ` (${templateAktif.length} material)`
                  : ''}
                . Isi <strong>Jumlah resep</strong> di atas untuk melihat rincian otomatis pemakaian material.
              </div>
            )}

            {otomatis.baris.length > 0 && (
              <ul className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200">
                {otomatis.baris.map((m) => {
                  const sisaLayak = m.stokLayakPakai ?? m.sisa;
                  const expiredQty = m.stokKedaluwarsa ?? 0;
                  const kurang = m.jumlah > sisaLayak;
                  return (
                  <li key={`${m.jenis}-${m.kode}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-zinc-600">
                        {m.jenis}
                      </span>
                      <span className="truncate font-medium text-zinc-800">{m.nama}</span>
                      {expiredQty > 0 && (
                        <span className="shrink-0 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
                          Kedaluwarsa
                        </span>
                      )}
                    </div>
                    <span className={`shrink-0 text-right font-semibold tabular-nums ${kurang ? 'text-rose-700' : 'text-zinc-900'}`}>
                      {m.jumlah} {m.satuan}
                      <span className="ml-1 font-normal text-zinc-500">
                        ({expiredQty > 0 ? `layak pakai ${sisaLayak}` : `sisa ${m.sisa}`})
                      </span>
                    </span>
                  </li>
                  );
                })}
              </ul>
            )}
            {bahanDipakai.some((kode) => {
              const info = stok.find((s) => s.jenis === 'bahan' && s.kode === kode);
              return (info?.stokKedaluwarsa ?? 0) > 0;
            }) && (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between"
              >
                <p>
                  Ada bahan baku yang dipakai memiliki stok <strong>kedaluwarsa</strong>.
                  Bahan kedaluwarsa tidak boleh dipakai agar tidak tercampur dengan produk bagus.
                </p>
                <Link
                  href="/bahan-baku"
                  className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-full border border-rose-300 bg-white px-4 text-xs font-semibold text-rose-800 transition hover:bg-rose-100"
                >
                  Cek Bahan Baku
                </Link>
              </div>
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
                  const todayIso = getTodayJakartaIso();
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
                        {pilihan.map((l) => {
                          const isExpiredLot = Boolean(
                            l.tgl_kedaluwarsa && l.tgl_kedaluwarsa <= todayIso,
                          );
                          return (
                            <option
                              key={l.id}
                              value={l.id}
                              disabled={isExpiredLot}
                            >
                              {formatTanggalID(l.tanggal)} · {l.no_lot || l.sumber}
                              {isExpiredLot && l.tgl_kedaluwarsa
                                ? ` · KEDALUWARSA (tanggal kedaluwarsa ${formatTanggalID(l.tgl_kedaluwarsa)}) — tidak dapat dipakai`
                                : l.tgl_kedaluwarsa
                                  ? ` · tanggal kedaluwarsa ${formatTanggalID(l.tgl_kedaluwarsa)}`
                                  : ''}
                            </option>
                          );
                        })}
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
                Belum ada material ditambahkan. Batch wajib memiliki minimal
                satu bahan baku.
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
                            .map((item) => {
                              const sisaLayak =
                                item.jenis === 'bahan'
                                  ? (item.stokLayakPakai ?? item.sisa)
                                  : item.sisa;
                              const expiredQty =
                                item.jenis === 'bahan'
                                  ? (item.stokKedaluwarsa ?? 0)
                                  : 0;
                              const allExpired =
                                item.sisa > 0 && sisaLayak <= 0 && expiredQty > 0;
                              return (
                                <option
                                  key={item.kode}
                                  value={item.kode}
                                  disabled={sisaLayak <= 0}
                                >
                                  {item.kode} — {item.nama} (
                                  {allExpired
                                    ? 'Kedaluwarsa — tidak dapat dipakai'
                                    : sisaLayak <= 0
                                      ? 'Habis'
                                      : expiredQty > 0
                                        ? `layak pakai ${sisaLayak} ${item.satuan}, kedaluwarsa ${expiredQty} ${item.satuan}`
                                        : `sisa ${item.sisa} ${item.satuan}`}
                                  )
                                </option>
                              );
                            })}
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
                          min={0.01}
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

          <section className="space-y-4 p-5 sm:p-8">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">4. Kemasan</h2>
              <p className="text-sm text-zinc-500">
                Boleh lebih dari satu ukuran. Stok kemasan dan label terpotong otomatis.
              </p>
            </div>

            {barisKemasan.map((row, index) => (
              <div key={index} className="grid gap-3 sm:grid-cols-[2fr_1fr_2fr_auto] sm:items-end">
                <label className="block text-sm font-medium text-zinc-700">
                  Kemasan
                  <select
                    value={row.kode}
                    onChange={(e) => ubahKemasan(index, { kode: e.target.value, label: null })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900"
                  >
                    <option value="">Pilih kemasan</option>
                    {stokKemasan.map((k) => (
                      <option key={k.kode} value={k.kode}>
                        {k.nama} (sisa {k.sisa}
                        {pcsPerKemasan(k.nama) === null ? ', berat belum diisi' : `, isi ${pcsPerKemasan(k.nama)} pcs`})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm font-medium text-zinc-700">
                  Jumlah
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={row.jumlah}
                    onChange={(e) => ubahKemasan(index, { jumlah: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900"
                  />
                </label>
                <label className="block text-sm font-medium text-zinc-700">
                  Label
                  <select
                    value={row.label}
                    onChange={(e) => ubahKemasan(index, { label: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900"
                  >
                    <option value="">Tanpa label</option>
                    {stokLabel.map((l) => (
                      <option key={l.kode} value={l.kode}>
                        {l.nama} (sisa {l.sisa})
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => setIsiKemasan((prev) => prev.filter((_, i) => i !== index))}
                  className="min-h-[44px] px-2 text-sm font-medium text-rose-700 hover:underline"
                >
                  Hapus
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() => setIsiKemasan((prev) => [...prev, { kode: '', jumlah: '', label: null }])}
              className="min-h-[44px] rounded-full border border-emerald-200 bg-emerald-50/50 px-4 text-sm font-semibold text-[#155E3E]"
            >
              + Tambah kemasan
            </button>

            <p
              aria-live="polite"
              className={`rounded-2xl border px-4 py-3 text-sm ${sisaPcs < 0 ? 'border-rose-200 bg-rose-50 text-rose-900' : 'border-zinc-200 text-zinc-800'}`}
            >
              Produk jadi {pcsBagus} pcs, dikemas {pcsDikemas} pcs,{' '}
              <strong>
                {sisaPcs < 0 ? `kurang ${-sisaPcs} pcs` : `sisa ${sisaPcs} pcs (${sisaPcs * 10} g)`}
              </strong>
            </p>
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