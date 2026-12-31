'use client';

import { FormEvent, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Plus, X } from 'lucide-react';
import { useKonfirmasi } from '@/components/Konfirmasi';
import { AppShell } from '@/components/AppShell';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { StatusBadge } from '@/components/StatusBadge';
import { useSessionQuery } from '@/features/auth';
import { fetchBahanBakuMonitoring } from '@/features/bahan-baku/api';
import {
  createProdukKeluar,
  fetchDashboard,
  formatNumberId,
  type DashboardResponse,
} from '@/lib/api';
import { getTodayJakartaIso } from '@/lib/utils';
import {
  addBatchMaterial,
  type BatchProduksi,
  deleteBatch,
  fetchBatchDetail,
  formatTanggalID,
  JENIS_MATERIAL_OPTIONS,
  type JenisMaterial,
  updateBatchHasil,
} from '@/lib/batches';

function resolveBackTarget(from: string | null): {
  href: string;
  label: string;
} {
  switch (from) {
    case 'produk':
      return { href: '/produk', label: '← Kembali ke Produk' };
    case 'produk-keluar':
      return {
        href: '/produk?tab=keluar',
        label: '← Kembali ke Produk Keluar',
      };
    case 'beranda':
      return { href: '/', label: '← Kembali ke Beranda' };
    case 'kemasan-label':
      return {
        href: '/kemasan-label',
        label: '← Kembali ke Kemasan & Label',
      };
    default:
      return { href: '/batches', label: '← Kembali ke Batch Produksi' };
  }
}

function BatchDetailContent() {
  const params = useParams<{ kode_batch: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const from = searchParams.get('from');
  const varianParam = searchParams.get('varian');
  const backTarget = resolveBackTarget(from);
  const { data: user } = useSessionQuery();
  const canDeleteBatch = user?.peran === 'ADMIN' || user?.peran === 'PENGURUS';
  const canEditBatch =
    user?.peran === 'ADMIN' ||
    user?.peran === 'OPERATOR' ||
    user?.peran === 'PENGURUS';
  const kodeBatch = decodeURIComponent(params.kode_batch);
  const buildDetailHref = (varianId?: number) => {
    const sp = new URLSearchParams();
    if (from) sp.set('from', from);
    if (varianId !== undefined) sp.set('varian', String(varianId));
    const qs = sp.toString();
    return `/batches/${encodeURIComponent(kodeBatch)}${qs ? `?${qs}` : ''}`;
  };

  const [batch, setBatch] = useState<BatchProduksi | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [jumlahDiproduksi, setJumlahDiproduksi] = useState('');
  const [jumlahReject, setJumlahReject] = useState('');
  const [catatan, setCatatan] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasilError, setHasilError] = useState<string | null>(null);

  // State modal Lengkapi Material
  const [materialModalOpen, setMaterialModalOpen] = useState(false);
  const [stockCatalog, setStockCatalog] = useState<DashboardResponse | null>(null);
  const [bahanExpiryMap, setBahanExpiryMap] = useState<
    Record<string, { stokLayakPakai: number; stokKedaluwarsa: number }>
  >({});
  const [disposing, setDisposing] = useState(false);
  const [matJenis, setMatJenis] = useState<JenisMaterial>('label');
  const [matKode, setMatKode] = useState('');
  const [matTerpakai, setMatTerpakai] = useState('');
  const [matRusak, setMatRusak] = useState('0');
  const [matSaving, setMatSaving] = useState(false);
  const [matError, setMatError] = useState<string | null>(null);
  const [matFeedback, setMatFeedback] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBatchDetail(kodeBatch);
      setBatch(data);
      setJumlahDiproduksi(String(data.jumlah_diproduksi));
      setJumlahReject(String(data.jumlah_reject));
      setCatatan(data.catatan ?? '');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat detail batch.',
      );
    } finally {
      setLoading(false);
    }
  }, [kodeBatch]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const materialOptions = useMemo(() => {
    if (!stockCatalog) return [];
    if (matJenis === 'bahan') {
      return stockCatalog.bahanBaku.map((i) => {
        const exp = bahanExpiryMap[i.kode];
        return {
          kode: i.kode,
          nama: i.nama,
          satuan: i.satuan,
          sisa: i.sisa,
          stokLayakPakai: exp?.stokLayakPakai ?? i.sisa,
          stokKedaluwarsa: exp?.stokKedaluwarsa ?? 0,
        };
      });
    }
    if (matJenis === 'kemasan') {
      return stockCatalog.kemasan.map((i) => ({
        kode: i.kode,
        nama: i.nama,
        satuan: i.satuan,
        sisa: i.sisa,
        stokLayakPakai: i.sisa,
        stokKedaluwarsa: 0,
      }));
    }
    if (matJenis === 'label') {
      return stockCatalog.label.map((i) => ({
        kode: i.kode,
        nama: i.nama,
        satuan: i.satuan,
        sisa: i.sisa,
        stokLayakPakai: i.sisa,
        stokKedaluwarsa: 0,
      }));
    }
    return stockCatalog.perlengkapan.map((i) => ({
      kode: i.kode_perlengkapan,
      nama: i.nama_perlengkapan,
      satuan: i.satuan,
      sisa: i.sisa,
      stokLayakPakai: i.sisa,
      stokKedaluwarsa: 0,
    }));
  }, [stockCatalog, matJenis, bahanExpiryMap]);

  useEffect(() => {
    if (!materialModalOpen) return;
    if (
      materialOptions.length > 0 &&
      !materialOptions.some((o) => o.kode === matKode && o.stokLayakPakai > 0)
    ) {
      const firstAvailable = materialOptions.find((o) => o.stokLayakPakai > 0);
      setMatKode(firstAvailable?.kode ?? '');
    }
  }, [materialModalOpen, materialOptions, matKode]);

  const openMaterialModal = async (
    presetJenis: JenisMaterial = 'label',
    presetJumlah = '',
  ) => {
    setMatJenis(presetJenis);
    setMatKode('');
    setMatTerpakai(presetJumlah);
    setMatRusak('0');
    setMatError(null);
    setMaterialModalOpen(true);
    try {
      const [catalog, bahanMon] = await Promise.all([
        fetchDashboard(),
        fetchBahanBakuMonitoring().catch(() => null),
      ]);
      setStockCatalog(catalog);
      const nextMap: Record<
        string,
        { stokLayakPakai: number; stokKedaluwarsa: number }
      > = {};
      for (const item of bahanMon?.items ?? []) {
        nextMap[item.kode_bahan] = {
          stokLayakPakai: item.stok_layak_pakai ?? item.sisa,
          stokKedaluwarsa: item.stok_kedaluwarsa ?? 0,
        };
      }
      setBahanExpiryMap(nextMap);
    } catch (err) {
      setMatError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar material dari server.',
      );
    }
  };

  const { konfirmasi, dialogKonfirmasi } = useKonfirmasi();

  async function handleAddMaterialSubmit(e: FormEvent) {
    e.preventDefault();
    setMatError(null);
    const terpakaiNum = Number(matTerpakai);
    const rusakNum = Number(matRusak || 0);
    if (!matKode) {
      setMatError('Pilih material terlebih dahulu.');
      return;
    }
    if (!Number.isFinite(terpakaiNum) || terpakaiNum <= 0) {
      setMatError('Jumlah terpakai harus lebih dari 0.');
      return;
    }
    if (!Number.isFinite(rusakNum) || rusakNum < 0) {
      setMatError('Jumlah rusak tidak boleh negatif.');
      return;
    }

    const setuju = await konfirmasi({
      judul: 'Simpan pemakaian material?',
      rincian: [
        ['Batch', kodeBatch],
        ['Material', materialOptions.find((o) => o.kode === matKode)?.nama ?? matKode],
        ['Jumlah terpakai', formatNumberId(terpakaiNum)],
        ['Jumlah rusak', formatNumberId(rusakNum)],
      ],
    });
    if (!setuju) return;

    setMatSaving(true);
    try {
      const updated = await addBatchMaterial(kodeBatch, {
        jenis: matJenis,
        kode_material: matKode,
        jumlah_terpakai: terpakaiNum,
        jumlah_rusak: rusakNum,
      });
      setBatch(updated);
      setMaterialModalOpen(false);
      setMatFeedback(
        `Pemakaian ${matKode} (${formatNumberId(terpakaiNum)}) berhasil ditambahkan ke batch ${kodeBatch}.`,
      );
    } catch (err) {
      setMatError(
        err instanceof Error
          ? err.message
          : 'Gagal menambahkan pemakaian material.',
      );
    } finally {
      setMatSaving(false);
    }
  }

  const kemasanTerpakai = (batch?.material ?? [])
    .filter((m) => m.jenis === 'kemasan')
    .reduce((sum, m) => sum + Number(m.jumlah_terpakai), 0);
  const labelTerpakai = (batch?.material ?? [])
    .filter((m) => m.jenis === 'label')
    .reduce((sum, m) => sum + Number(m.jumlah_terpakai), 0);
  const selisihLabelKemasan = labelTerpakai - kemasanTerpakai;

  async function handleSaveHasil(e: FormEvent) {
    e.preventDefault();
    const isMultiVarian = (batch?.hasil_kemasan?.length ?? 0) > 1;
    const setuju = await konfirmasi({
      judul: 'Simpan perubahan hasil produksi?',
      rincian: [
        ['Batch', kodeBatch],
        ...(isMultiVarian
          ? []
          : ([
              [
                'Jumlah diproduksi',
                `${Number(jumlahDiproduksi)} ${batch?.hasil_kemasan?.length ? 'kemasan' : 'pcs'}`,
              ],
            ] as [string, string][])),
        ['Jumlah reject', `${Number(jumlahReject || 0)} pcs`],
      ],
    });
    if (!setuju) return;
    setSaving(true);
    setSaveMessage(null);
    setHasilError(null);
    try {
      const updated = await updateBatchHasil(kodeBatch, {
        ...(isMultiVarian ? {} : { jumlah_diproduksi: Number(jumlahDiproduksi) }),
        jumlah_reject: Number(jumlahReject || 0),
        catatan: catatan.trim() || null,
      });
      setBatch(updated);
      setSaveMessage('Hasil produksi berhasil diperbarui.');
    } catch (err) {
      setHasilError(
        err instanceof Error ? err.message : 'Gagal memperbarui hasil.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleMusnahkanBatch() {
    if (!batch) return;
    const activeVarian =
      batch.hasil_kemasan?.find((h) => String(h.id) === varianParam) ?? null;
    const targetJumlah = activeVarian
      ? activeVarian.sisa_kemasan
      : batch.sisa_stok;
    if (targetJumlah <= 0) return;
    const satuanLabel = activeVarian ? 'kemasan' : 'pcs';
    const targetNama = activeVarian
      ? activeVarian.nama_produk
      : batch.produk?.nama_produk ?? batch.kode_produk;
    const tanggal = getTodayJakartaIso();
    const setuju = await konfirmasi({
      judul: activeVarian
        ? `Tarik & musnahkan ${activeVarian.nama_produk} (${batch.kode_batch})?`
        : `Tarik & musnahkan batch ${batch.kode_batch}?`,
      rincian: [
        ['Batch', batch.kode_batch],
        ['Varian', targetNama],
        ['Jumlah keluar', `${targetJumlah} ${satuanLabel}`],
        ['Tujuan', 'rusak (pemusnahan kedaluwarsa)'],
        ['Tanggal', formatTanggalID(`${tanggal}T00:00:00Z`)],
      ],
      catatan: `Sisa stok ${activeVarian ? 'varian' : 'batch'} akan menjadi 0 ${satuanLabel} (status Habis) dan otomatis tercatat di Laporan Produk Keluar serta Laporan Kedaluwarsa & Pemusnahan.`,
    });
    if (!setuju) return;

    setDisposing(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      await createProdukKeluar({
        tanggal,
        kode_batch: batch.kode_batch,
        jumlah: targetJumlah,
        tujuan: 'rusak',
        id_hasil_kemasan: activeVarian?.id,
        keterangan: `Pemusnahan produk kedaluwarsa (tanggal kedaluwarsa ${formatTanggalID(batch.tanggal_expired)})`,
      });
      setSaveMessage(
        `${activeVarian ? `${activeVarian.nama_produk} pada batch ` : 'Batch '}${batch.kode_batch} (${targetJumlah} ${satuanLabel}) telah ditarik dan dicatat keluar sebagai produk rusak.`,
      );
      await loadDetail();
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Gagal mencatat pemusnahan batch kedaluwarsa.',
      );
    } finally {
      setDisposing(false);
    }
  }

  function handleDeleteBatch() {
    if (!batch) return;
    if ((batch.material?.length ?? 0) > 0 || (batch.keluar?.length ?? 0) > 0) {
      setSaveError(
        'Batch tidak dapat dihapus karena masih memiliki riwayat pemakaian material atau produk keluar.',
      );
      return;
    }
    setDeleteError(null);
    setConfirmDeleteOpen(true);
  }

  async function confirmDeleteBatch() {
    if (!batch) return;
    setDeleting(true);
    setDeleteError(null);
    setSaveError(null);
    try {
      await deleteBatch(batch.kode_batch);
      setConfirmDeleteOpen(false);
      router.push(backTarget.href);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Gagal menghapus batch.',
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <Link
            href={backTarget.href}
            className="inline-flex min-h-[44px] items-center text-base font-medium text-zinc-600 hover:text-zinc-900"
          >
            {backTarget.label}
          </Link>
        </div>

        {loading ? (
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-10 text-center text-base text-zinc-500">
            Memuat detail batch...
          </div>
        ) : error || !batch ? (
          <div
            role="alert"
            className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-base text-rose-900"
          >
            <p className="font-semibold">Gagal memuat detail batch</p>
            <p className="mt-1">{error ?? 'Batch tidak ditemukan.'}</p>
            <button
              type="button"
              onClick={() => void loadDetail()}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-full border border-rose-300 bg-white px-5 text-sm font-semibold text-rose-800 hover:bg-rose-100"
            >
              Coba lagi
            </button>
          </div>
        ) : (() => {
          const selectedVarian =
            batch.hasil_kemasan?.find((h) => String(h.id) === varianParam) ??
            null;
          const displayDiproduksi = selectedVarian
            ? selectedVarian.jumlah_kemasan
            : batch.jumlah_diproduksi;
          const displayKeluar = selectedVarian
            ? selectedVarian.jumlah_keluar
            : batch.total_keluar;
          const displaySisa = selectedVarian
            ? selectedVarian.sisa_kemasan
            : batch.sisa_stok;
          const effectiveStatus = selectedVarian
            ? selectedVarian.sisa_kemasan <= 0
              ? 'Habis'
              : batch.sisa_hari <= 0
                ? 'Expired'
                : batch.sisa_hari <= 10
                  ? 'Mendekati expired'
                  : 'Aman'
            : batch.status;
          const filteredKeluar = selectedVarian
            ? (batch.keluar ?? []).filter(
                (k) => k.id_hasil_kemasan === selectedVarian.id,
              )
            : batch.keluar ?? [];
          const hasOtherKeluar =
            Boolean(selectedVarian) &&
            (batch.keluar?.length ?? 0) > filteredKeluar.length;
          return (
          <>
            {/* Ringkasan utama & angka produksi */}
            <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
              <div className="flex flex-col gap-4 border-b border-zinc-200/80 p-6 sm:flex-row sm:items-start sm:justify-between sm:p-8">
                <div className="space-y-1.5">
                  {selectedVarian ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-[#155E3E]">
                        Varian dipilih: {selectedVarian.nama_produk}
                      </span>
                      {(batch.hasil_kemasan?.length ?? 0) > 1 && (
                        <Link
                          href={buildDetailHref()}
                          className="text-xs font-semibold text-zinc-500 underline-offset-4 hover:text-[#155E3E] hover:underline"
                        >
                          Lihat semua varian batch
                        </Link>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm font-medium text-zinc-500">
                      {batch.hasil_kemasan && batch.hasil_kemasan.length > 1
                        ? batch.hasil_kemasan.map((h) => h.nama_produk).join(' · ')
                        : batch.produk?.nama_produk ?? batch.kode_produk}
                    </p>
                  )}
                  <h1 className="font-mono text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
                    {batch.kode_batch}
                  </h1>
                  <p className="text-base text-zinc-700">
                    Produksi {formatTanggalID(batch.tanggal_produksi)} · Tanggal kedaluwarsa{' '}
                    <span className="font-semibold text-zinc-900">
                      {formatTanggalID(batch.tanggal_expired)}
                    </span>{' '}
                    (
                    {batch.sisa_hari === 0
                      ? 'Kedaluwarsa hari ini'
                      : batch.sisa_hari < 0
                        ? `Lewat ${Math.abs(batch.sisa_hari)} hari`
                        : `${batch.sisa_hari} hari lagi`}
                    )
                  </p>
                  <p className="text-sm text-zinc-500">
                    Pelaksana: {batch.pelaksana}
                  </p>
                </div>
                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <StatusBadge status={effectiveStatus} />
                  {user && user.peran !== 'OPERATOR' && (
                    <Link
                      href={`/batch/${encodeURIComponent(batch.kode_batch)}?from=${encodeURIComponent(from || 'batches')}`}
                      className="inline-flex min-h-[40px] items-center text-sm font-semibold text-[#155E3E] hover:underline"
                    >
                      Telusuri asal bahan
                    </Link>
                  )}
                  {canDeleteBatch && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDeleteBatch()}
                        disabled={
                          deleting ||
                          (batch.material?.length ?? 0) > 0 ||
                          (batch.keluar?.length ?? 0) > 0
                        }
                        title={
                          (batch.material?.length ?? 0) > 0 ||
                          (batch.keluar?.length ?? 0) > 0
                            ? 'Batch yang memiliki riwayat tidak dapat dihapus agar laporan tetap akurat.'
                            : undefined
                        }
                        className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {deleting ? 'Menghapus...' : 'Hapus Batch'}
                      </button>
                      {((batch.material?.length ?? 0) > 0 ||
                        (batch.keluar?.length ?? 0) > 0) && (
                        <p className="max-w-60 text-left text-xs text-zinc-500 sm:text-right">
                          Batch yang memiliki riwayat pemakaian bahan atau produk
                          keluar tidak dapat dihapus agar laporan tetap akurat.
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>

              {saveMessage && (
                <p role="status" className="border-b border-emerald-200 bg-emerald-50 px-6 py-3 text-sm font-medium text-emerald-900 sm:px-8">
                  {saveMessage}
                </p>
              )}

              {saveError && (
                <p role="alert" className="border-b border-rose-200 bg-rose-50 px-6 py-3 text-sm text-rose-900 sm:px-8">
                  {saveError}
                </p>
              )}

              <dl className="grid grid-cols-2 divide-y divide-zinc-200/80 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                <div className="p-5 sm:p-6">
                  <dt className="text-sm text-zinc-500">Diproduksi</dt>
                  <dd className="mt-1 text-3xl font-bold tabular-nums text-zinc-900">
                    {displayDiproduksi}
                  </dd>
                  {selectedVarian && (batch.hasil_kemasan?.length ?? 0) > 1 && (
                    <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                      Total batch: {batch.jumlah_diproduksi}
                    </p>
                  )}
                </div>
                <div className="border-l border-zinc-200/80 p-5 sm:border-l-0 sm:p-6">
                  <dt className="text-sm text-zinc-500">Keluar</dt>
                  <dd className="mt-1 text-3xl font-bold tabular-nums text-zinc-900">
                    {displayKeluar}
                  </dd>
                  {selectedVarian && (batch.hasil_kemasan?.length ?? 0) > 1 && (
                    <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                      Total batch: {batch.total_keluar}
                    </p>
                  )}
                </div>
                <div className="p-5 sm:p-6">
                  <dt className="text-sm text-zinc-500">Sisa Stok</dt>
                  <dd className="mt-1 text-3xl font-bold tabular-nums text-zinc-900">
                    {displaySisa}
                  </dd>
                  {selectedVarian && (batch.hasil_kemasan?.length ?? 0) > 1 && (
                    <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                      Total batch: {batch.sisa_stok}
                    </p>
                  )}
                </div>
                <div className="border-l border-zinc-200/80 p-5 sm:border-l-0 sm:p-6">
                  <dt className="text-sm text-zinc-500">Reject</dt>
                  <dd className="mt-1 text-3xl font-bold tabular-nums text-rose-700">
                    {batch.jumlah_reject}
                  </dd>
                </div>
              </dl>
            </section>

            {effectiveStatus === 'Expired' && displaySisa > 0 && (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-3xl border border-rose-200 bg-rose-50 px-6 py-5 text-rose-950 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <p className="text-base font-bold text-rose-900">
                    {selectedVarian
                      ? `Varian ${selectedVarian.nama_produk} sudah kedaluwarsa — jangan dijual`
                      : 'Batch ini sudah kedaluwarsa — jangan dijual'}
                  </p>
                  <p className="text-sm text-rose-800">
                    Sisa{' '}
                    <strong>
                      {displaySisa} {selectedVarian ? 'kemasan' : 'pcs'}
                    </strong>{' '}
                    hanya boleh dikeluarkan sebagai produk{' '}
                    <strong>rusak (pemusnahan)</strong> agar tidak tercampur
                    dengan produk layak jual.
                  </p>
                </div>
                {canEditBatch && (
                  <button
                    type="button"
                    disabled={disposing}
                    onClick={() => void handleMusnahkanBatch()}
                    className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-rose-700 px-5 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:opacity-60"
                  >
                    {disposing
                      ? 'Memproses...'
                      : `Tarik & Musnahkan (${displaySisa} ${selectedVarian ? 'kemasan' : 'pcs'})`}
                  </button>
                )}
              </div>
            )}

            {/* Varian Kemasan dalam Batch Ini */}
            {batch.hasil_kemasan && batch.hasil_kemasan.length > 0 && (
              <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
                <div className="border-b border-zinc-200/80 px-6 py-5 sm:px-8">
                  <h2 className="text-lg font-semibold text-zinc-900">
                    Varian Kemasan dalam Batch Ini
                  </h2>
                  <p className="mt-0.5 text-sm text-zinc-500">
                    Rincian hasil pengemasan dan sisa stok untuk setiap varian ukuran pada batch {batch.kode_batch}.
                  </p>
                </div>
                <div className="grid gap-3 p-6 sm:grid-cols-2 sm:p-8">
                  {batch.hasil_kemasan.map((h) => {
                    const habis = h.sisa_kemasan <= 0;
                    const isFocused = selectedVarian?.id === h.id;
                    return (
                      <article
                        key={h.id}
                        className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 transition ${
                          isFocused
                            ? 'border-[#155E3E] bg-emerald-50/60 ring-2 ring-[#155E3E]/25'
                            : 'border-zinc-200/80 bg-[#F7FAF8]/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-zinc-900">
                                {h.nama_produk}
                              </p>
                              {isFocused && (
                                <span className="inline-flex rounded-full bg-[#155E3E] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                                  Sedang dilihat
                                </span>
                              )}
                            </div>
                            <p className="font-mono text-xs text-zinc-500">
                              {h.kode_produk}
                            </p>
                          </div>
                          <span
                            className={`inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              habis
                                ? 'border-zinc-200 bg-zinc-100 text-zinc-600'
                                : 'border-emerald-200 bg-emerald-50 text-[#155E3E]'
                            }`}
                          >
                            {habis ? 'Habis' : 'Tersedia'}
                          </span>
                        </div>

                        <dl className="grid grid-cols-3 gap-2 border-y border-zinc-200/70 py-3 text-sm">
                          <div>
                            <dt className="text-zinc-500">Diproduksi</dt>
                            <dd className="font-semibold tabular-nums text-zinc-900">
                              {h.jumlah_kemasan}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-zinc-500">Keluar</dt>
                            <dd className="font-semibold tabular-nums text-zinc-700">
                              {h.jumlah_keluar}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-zinc-500">Sisa</dt>
                            <dd className="font-bold tabular-nums text-[#155E3E]">
                              {h.sisa_kemasan} kemasan
                            </dd>
                          </div>
                        </dl>

                        <div className="flex flex-wrap gap-2">
                          {!isFocused &&
                            (batch.hasil_kemasan?.length ?? 0) > 1 && (
                              <Link
                                href={buildDetailHref(h.id)}
                                className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-full border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
                              >
                                Lihat detail varian
                              </Link>
                            )}
                          {canEditBatch &&
                            h.sisa_kemasan > 0 &&
                            batch.status !== 'Expired' && (
                              <Link
                                href="/produk?tab=keluar"
                                className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-full border border-emerald-200 bg-white px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50"
                              >
                                Catat Keluar
                              </Link>
                            )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Rincian pemakaian material (D-09) */}
            <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
              <div className="flex flex-col gap-3 border-b border-zinc-200/80 px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
                <h2 className="text-lg font-semibold text-zinc-900">
                  Pemakaian Material
                </h2>
                {canEditBatch && (
                  <button
                    type="button"
                    onClick={() =>
                      void openMaterialModal(
                        selisihLabelKemasan < 0
                          ? 'label'
                          : selisihLabelKemasan > 0
                            ? 'kemasan'
                            : 'bahan',
                        selisihLabelKemasan !== 0
                          ? String(Math.abs(selisihLabelKemasan))
                          : '',
                      )
                    }
                    className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#155E3E] px-4 text-sm font-semibold text-white transition hover:bg-[#104A31]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Lengkapi Material
                  </button>
                )}
              </div>

              {matFeedback && (
                <div
                  role="status"
                  className="flex items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50 px-6 py-3 text-sm font-medium text-emerald-900 sm:px-8"
                >
                  <span>{matFeedback}</span>
                  <button
                    type="button"
                    onClick={() => setMatFeedback(null)}
                    aria-label="Tutup pesan"
                    className="rounded-full p-1 hover:bg-emerald-100"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              {selisihLabelKemasan !== 0 && (
                <div className="flex flex-col gap-3 border-b border-amber-200 bg-amber-50 px-6 py-3.5 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between sm:px-8">
                  <p>
                    <strong>Selisih kemasan vs label:</strong> kemasan{' '}
                    <span className="tabular-nums font-semibold">
                      {formatNumberId(kemasanTerpakai)}
                    </span>
                    , label{' '}
                    <span className="tabular-nums font-semibold">
                      {formatNumberId(labelTerpakai)}
                    </span>{' '}
                    (
                    {selisihLabelKemasan < 0
                      ? `kurang ${formatNumberId(Math.abs(selisihLabelKemasan))} label`
                      : `kurang ${formatNumberId(selisihLabelKemasan)} kemasan`}
                    ).
                  </p>
                  {canEditBatch && (
                    <button
                      type="button"
                      onClick={() =>
                        void openMaterialModal(
                          selisihLabelKemasan < 0 ? 'label' : 'kemasan',
                          String(Math.abs(selisihLabelKemasan)),
                        )
                      }
                      className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-amber-300 bg-white px-4 text-sm font-semibold text-amber-950 hover:bg-amber-100"
                    >
                      {selisihLabelKemasan < 0
                        ? `Tambah ${formatNumberId(Math.abs(selisihLabelKemasan))} Label`
                        : `Tambah ${formatNumberId(selisihLabelKemasan)} Kemasan`}
                    </button>
                  )}
                </div>
              )}

              {!batch.material || batch.material.length === 0 ? (
                <p className="px-6 py-6 text-base text-zinc-500 sm:px-8">
                  Belum ada catatan pemakaian material pada batch ini.
                </p>
              ) : (
                <>
                  {/* HP */}
                  <ul className="divide-y divide-zinc-200/80 lg:hidden">
                    {batch.material.map((m) => (
                      <li key={m.id} className="space-y-1 px-6 py-4">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-base font-semibold text-zinc-900">
                            {m.kode_material}
                          </span>
                          <span className="text-sm capitalize text-zinc-500">
                            {m.jenis}
                          </span>
                        </div>
                        <p className="text-base text-zinc-700">
                          Terpakai:{' '}
                          <span className="font-semibold tabular-nums">
                            {String(m.jumlah_terpakai)}
                          </span>{' '}
                          · Rusak:{' '}
                          <span className="tabular-nums">
                            {String(m.jumlah_rusak)}
                          </span>
                        </p>
                        {m.id_bahan_masuk && (
                          <p className="text-sm text-zinc-500">
                            ID bahan masuk: #{m.id_bahan_masuk}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>

                  {/* Desktop */}
                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full text-left text-base">
                      <thead className="border-b border-zinc-200/80 text-sm text-zinc-500">
                        <tr>
                          <th className="px-8 py-3.5 font-medium">Jenis</th>
                          <th className="px-4 py-3.5 font-medium">
                            Kode Material
                          </th>
                          <th className="px-4 py-3.5 font-medium">
                            ID Bahan Masuk
                          </th>
                          <th className="px-4 py-3.5 text-right font-medium">
                            Terpakai
                          </th>
                          <th className="px-8 py-3.5 text-right font-medium">
                            Rusak
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200/80">
                        {batch.material.map((m) => (
                          <tr key={m.id}>
                            <td className="px-8 py-3.5 capitalize text-zinc-700">
                              {m.jenis}
                            </td>
                            <td className="px-4 py-3.5 font-mono font-medium text-zinc-900">
                              {m.kode_material}
                            </td>
                            <td className="px-4 py-3.5 text-zinc-600">
                              {m.id_bahan_masuk ? `#${m.id_bahan_masuk}` : '—'}
                            </td>
                            <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-zinc-900">
                              {String(m.jumlah_terpakai)}
                            </td>
                            <td className="px-8 py-3.5 text-right tabular-nums text-zinc-600">
                              {String(m.jumlah_rusak)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>

            {/* Riwayat produk keluar */}
            <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
              <div className="flex flex-col gap-1 border-b border-zinc-200/80 px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
                <div>
                  <h2 className="text-lg font-semibold text-zinc-900">
                    Riwayat Produk Keluar
                  </h2>
                  {selectedVarian && (
                    <p className="mt-0.5 text-sm text-zinc-500">
                      Menampilkan riwayat keluar khusus varian {selectedVarian.nama_produk}
                    </p>
                  )}
                </div>
                {hasOtherKeluar && (
                  <Link
                    href={buildDetailHref()}
                    className="text-sm font-semibold text-[#155E3E] hover:underline"
                  >
                    Tampilkan semua varian
                  </Link>
                )}
              </div>

              {filteredKeluar.length === 0 ? (
                <p className="px-6 py-6 text-base text-zinc-500 sm:px-8">
                  {selectedVarian
                    ? `Belum ada produk keluar untuk varian ${selectedVarian.nama_produk}.`
                    : 'Belum ada produk keluar dari batch ini.'}
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-zinc-200/80 lg:hidden">
                    {filteredKeluar.map((k) => (
                      <li key={k.id} className="space-y-1 px-6 py-4">
                        <div className="flex items-center justify-between">
                          <span className="text-base font-semibold text-zinc-900">
                            {k.jumlah}{' '}
                            {k.hasilKemasan?.produk?.nama_produk ? 'kemasan' : 'pcs'}
                          </span>
                          <span className="text-sm capitalize text-zinc-500">
                            {k.tujuan}
                          </span>
                        </div>
                        {k.hasilKemasan?.produk?.nama_produk && (
                          <p className="text-sm font-medium text-[#155E3E]">
                            {k.hasilKemasan.produk.nama_produk}
                          </p>
                        )}
                        <p className="text-sm text-zinc-600">
                          {formatTanggalID(k.tanggal)}
                          {k.keterangan ? ` · ${k.keterangan}` : ''}
                        </p>
                      </li>
                    ))}
                  </ul>

                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full text-left text-base">
                      <thead className="border-b border-zinc-200/80 text-sm text-zinc-500">
                        <tr>
                          <th className="px-6 py-3.5 font-medium sm:px-8">
                            Tanggal
                          </th>
                          <th className="px-4 py-3.5 font-medium">Varian</th>
                          <th className="px-4 py-3.5 text-right font-medium">
                            Jumlah
                          </th>
                          <th className="px-4 py-3.5 font-medium">Tujuan</th>
                          <th className="px-6 py-3.5 font-medium sm:px-8">
                            Keterangan
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200/80">
                        {filteredKeluar.map((k) => (
                          <tr key={k.id}>
                            <td className="px-6 py-3.5 text-zinc-700 sm:px-8">
                              {formatTanggalID(k.tanggal)}
                            </td>
                            <td className="px-4 py-3.5 text-zinc-700">
                              {k.hasilKemasan?.produk?.nama_produk ??
                                batch.produk?.nama_produk ??
                                '—'}
                            </td>
                            <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-zinc-900">
                              {k.jumlah}
                            </td>
                            <td className="px-4 py-3.5 capitalize text-zinc-700">
                              {k.tujuan}
                            </td>
                            <td className="px-6 py-3.5 text-zinc-600 sm:px-8">
                              {k.keterangan ?? '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>

            {/* Form perbarui hasil produksi (D-03) */}
            {canEditBatch && (
            <section className="rounded-3xl border border-zinc-200/80 bg-white p-6 sm:p-8">
              <h2 className="text-lg font-semibold text-zinc-900">
                Perbarui Hasil Produksi
              </h2>
              <p className="mt-0.5 text-sm text-zinc-500">
                Ubah jumlah produk jadi, reject, atau catatan bila ada koreksi.
              </p>

              <form onSubmit={handleSaveHasil} className="mt-5 space-y-5">
                {saveMessage && (
                  <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-base text-emerald-900">
                    {saveMessage}
                  </p>
                )}
                {hasilError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-base text-rose-900"
                  >
                    {hasilError}
                  </p>
                )}

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="edit_diproduksi"
                      className="mb-1.5 block text-base font-medium text-zinc-900"
                    >
                      Jumlah diproduksi (
                      {batch.hasil_kemasan?.length ? 'kemasan' : 'pcs'})
                    </label>
                    <input
                      id="edit_diproduksi"
                      type="number"
                      min={1}
                      required
                      disabled={(batch.hasil_kemasan?.length ?? 0) > 1}
                      value={jumlahDiproduksi}
                      onChange={(e) => setJumlahDiproduksi(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none disabled:bg-zinc-100 disabled:text-zinc-500 sm:text-base"
                    />
                    {(batch.hasil_kemasan?.length ?? 0) > 1 && (
                      <p className="mt-1 text-xs text-zinc-500">
                        Jumlah total dikunci untuk batch multi-varian agar rincian
                        kemasan tetap sinkron.
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="edit_reject"
                      className="mb-1.5 block text-base font-medium text-zinc-900"
                    >
                      Jumlah reject (pcs)
                    </label>
                    <input
                      id="edit_reject"
                      type="number"
                      min={0}
                      required
                      value={jumlahReject}
                      onChange={(e) => setJumlahReject(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="edit_catatan"
                    className="mb-1.5 block text-base font-medium text-zinc-900"
                  >
                    Catatan
                  </label>
                  <textarea
                    id="edit_catatan"
                    rows={2}
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-base font-semibold text-white transition hover:bg-[#104A31] disabled:opacity-60 sm:w-auto"
                  >
                    {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </button>
                </div>
              </form>
            </section>
            )}
          </>
          );
        })()}
      </div>

      {dialogKonfirmasi}

      <ConfirmDeleteDialog
        open={confirmDeleteOpen}
        title={batch ? `Hapus batch ${batch.kode_batch}?` : 'Hapus batch?'}
        description={
          batch
            ? batch.sisa_stok > 0
              ? `Apakah Anda yakin ingin menghapus batch ${batch.kode_batch}? Masih ada sisa stok ${batch.sisa_stok} pcs. Riwayat pemakaian bahan dan produk keluar tetap tersimpan.`
              : `Apakah Anda yakin ingin menghapus batch ${batch.kode_batch}? Riwayat pemakaian bahan dan produk keluar tetap tersimpan.`
            : ''
        }
        loading={deleting}
        error={deleteError}
        onCancel={() => {
          setConfirmDeleteOpen(false);
          setDeleteError(null);
        }}
        onConfirm={() => void confirmDeleteBatch()}
      />

      {/* Modal Lengkapi Material Batch */}
      {materialModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-add-material-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !matSaving) {
              setMaterialModalOpen(false);
            }
          }}
        >
          <div className="w-full max-w-lg rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-zinc-200/80 pb-4">
              <div>
                <h2
                  id="modal-add-material-title"
                  className="text-lg font-bold text-zinc-900"
                >
                  Lengkapi Pemakaian Material
                </h2>
                <p className="text-xs text-zinc-500">
                  Tambahkan pemakaian material yang belum tercatat pada batch{' '}
                  <span className="font-mono font-semibold">{kodeBatch}</span>.
                </p>
              </div>
              <button
                type="button"
                disabled={matSaving}
                onClick={() => setMaterialModalOpen(false)}
                aria-label="Tutup dialog"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {matError && (
              <div
                role="alert"
                className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
              >
                {matError}
              </div>
            )}

            <form onSubmit={handleAddMaterialSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="mat-jenis"
                  className="mb-1.5 block text-sm font-semibold text-zinc-900"
                >
                  Jenis material
                </label>
                <select
                  id="mat-jenis"
                  value={matJenis}
                  onChange={(e) => {
                    setMatJenis(e.target.value as JenisMaterial);
                    setMatKode('');
                  }}
                  className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                >
                  {JENIS_MATERIAL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="mat-kode"
                  className="mb-1.5 block text-sm font-semibold text-zinc-900"
                >
                  Pilih material
                </label>
                <select
                  id="mat-kode"
                  required
                  value={matKode}
                  onChange={(e) => setMatKode(e.target.value)}
                  className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                >
                  {materialOptions.length === 0 ? (
                    <option value="">Memuat daftar material...</option>
                  ) : (
                    materialOptions.map((opt) => {
                      const allExpired =
                        opt.sisa > 0 &&
                        opt.stokLayakPakai <= 0 &&
                        opt.stokKedaluwarsa > 0;
                      return (
                        <option
                          key={opt.kode}
                          value={opt.kode}
                          disabled={opt.stokLayakPakai <= 0}
                        >
                          {opt.kode} — {opt.nama} (
                          {allExpired
                            ? 'Kedaluwarsa — tidak dapat dipakai'
                            : opt.stokLayakPakai <= 0
                              ? 'Habis'
                              : opt.stokKedaluwarsa > 0
                                ? `layak pakai ${formatNumberId(opt.stokLayakPakai)} ${opt.satuan}, kedaluwarsa ${formatNumberId(opt.stokKedaluwarsa)} ${opt.satuan}`
                                : `sisa ${formatNumberId(opt.sisa)} ${opt.satuan}`}
                          )
                        </option>
                      );
                    })
                  )}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="mat-terpakai"
                    className="mb-1.5 block text-sm font-semibold text-zinc-900"
                  >
                    Jumlah terpakai
                  </label>
                  <input
                    id="mat-terpakai"
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={matTerpakai}
                    onChange={(e) => setMatTerpakai(e.target.value)}
                    placeholder="Contoh: 45"
                    className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                  />
                </div>
                <div>
                  <label
                    htmlFor="mat-rusak"
                    className="mb-1.5 block text-sm font-semibold text-zinc-900"
                  >
                    Jumlah rusak
                  </label>
                  <input
                    id="mat-rusak"
                    type="number"
                    step="any"
                    min="0"
                    value={matRusak}
                    onChange={(e) => setMatRusak(e.target.value)}
                    className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={matSaving}
                  onClick={() => setMaterialModalOpen(false)}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={matSaving || !matKode}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31] disabled:opacity-50"
                >
                  {matSaving ? 'Menyimpan...' : 'Simpan Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function BatchDetailPage() {
  return (
    <Suspense fallback={null}>
      <BatchDetailContent />
    </Suspense>
  );
}
