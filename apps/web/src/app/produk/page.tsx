'use client';

import { FormEvent, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Layers, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { ProdukKeluarSection } from '@/components/ProdukKeluarSection';
import { ShowMoreControl } from '@/components/ShowMoreControl';
import { useSessionQuery } from '@/features/auth';
import { fetchDashboard, formatNumberId } from '@/lib/api';
import {
  createProduct,
  deleteProduct,
  fetchProducts,
  JENIS_MATERIAL_OPTIONS,
  type JenisMaterial,
  type MasterProduk,
  type TemplateMaterialItem,
  updateProduct,
} from '@/lib/batches';

type ProdukTab = 'varian' | 'keluar';
const PAGE_SIZE = 10;

interface MaterialOption {
  kode: string;
  nama: string;
  jenis: JenisMaterial;
  satuan: string;
}

interface TemplateRowDraft {
  jenis: JenisMaterial;
  kode_material: string;
  jumlah_per_pcs: string;
}

function ProdukPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: user } = useSessionQuery();
  const canManageProducts = user?.peran === 'ADMIN';
  const initialTab: ProdukTab =
    searchParams.get('tab') === 'keluar' ? 'keluar' : 'varian';

  const [activeTab, setActiveTab] = useState<ProdukTab>(initialTab);
  const [produkList, setProdukList] = useState<MasterProduk[]>([]);
  const [materialOptions, setMaterialOptions] = useState<MaterialOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingKode, setDeletingKode] = useState<string | null>(null);
  const [editingKode, setEditingKode] = useState<string | null>(null);

  const [kodeProduk, setKodeProduk] = useState('');
  const [namaProduk, setNamaProduk] = useState('');
  const [masaSimpan, setMasaSimpan] = useState('30');
  const [templateRows, setTemplateRows] = useState<TemplateRowDraft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MasterProduk | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const formSectionRef = useRef<HTMLElement>(null);

  const materialMap = useMemo(() => {
    const map = new Map<string, MaterialOption>();
    for (const m of materialOptions) {
      map.set(`${m.jenis}:${m.kode}`, m);
    }
    return map;
  }, [materialOptions]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [products, dashResult] = await Promise.all([
        fetchProducts(),
        fetchDashboard().catch(() => null),
      ]);
      setProdukList(products);
      if (dashResult) {
        setMaterialOptions([
          ...dashResult.bahanBaku.map((item) => ({
            kode: item.kode,
            nama: item.nama,
            jenis: 'bahan' as const,
            satuan: item.satuan,
          })),
          ...dashResult.kemasan.map((item) => ({
            kode: item.kode,
            nama: item.nama,
            jenis: 'kemasan' as const,
            satuan: item.satuan,
          })),
          ...dashResult.label.map((item) => ({
            kode: item.kode,
            nama: item.nama,
            jenis: 'label' as const,
            satuan: item.satuan,
          })),
          ...dashResult.perlengkapan.map((item) => ({
            kode: item.kode_perlengkapan,
            nama: item.nama_perlengkapan,
            jenis: 'perlengkapan' as const,
            satuan: item.satuan,
          })),
        ]);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar varian produk dari server.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    setActiveTab(searchParams.get('tab') === 'keluar' ? 'keluar' : 'varian');
  }, [searchParams]);

  function switchTab(tab: ProdukTab) {
    setActiveTab(tab);
    router.replace(tab === 'keluar' ? '/produk?tab=keluar' : '/produk', {
      scroll: false,
    });
  }

  function resetForm() {
    setEditingKode(null);
    setKodeProduk('');
    setNamaProduk('');
    setMasaSimpan('30');
    setTemplateRows([]);
    setError(null);
  }

  function startEdit(produk: MasterProduk) {
    setEditingKode(produk.kode_produk);
    setKodeProduk(produk.kode_produk);
    setNamaProduk(produk.nama_produk);
    setMasaSimpan(String(produk.masa_simpan_hari));
    setTemplateRows(
      (produk.template_material ?? []).map((t) => ({
        jenis: t.jenis,
        kode_material: t.kode_material,
        jumlah_per_pcs: String(t.jumlah_per_pcs),
      })),
    );
    setError(null);
    setMessage(null);
    formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function addTemplateRow() {
    setTemplateRows((prev) => [
      ...prev,
      { jenis: 'bahan', kode_material: '', jumlah_per_pcs: '' },
    ]);
  }

  function removeTemplateRow(index: number) {
    setTemplateRows((prev) => prev.filter((_, idx) => idx !== index));
  }

  function updateTemplateRow(
    index: number,
    field: keyof TemplateRowDraft,
    value: string,
  ) {
    setTemplateRows((prev) =>
      prev.map((row, idx) =>
        idx === index
          ? {
              ...row,
              ...(field === 'jenis' ? { kode_material: '' } : {}),
              [field]: value,
            }
          : row,
      ),
    );
  }

  function copyTemplateFromProduct(sourceKode: string) {
    const source = produkList.find((p) => p.kode_produk === sourceKode);
    if (!source?.template_material?.length) return;
    setTemplateRows(
      source.template_material.map((t) => ({
        jenis: t.jenis,
        kode_material: t.kode_material,
        jumlah_per_pcs: String(t.jumlah_per_pcs),
      })),
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const kode = kodeProduk.trim().toUpperCase();
    const nama = namaProduk.trim();
    const hari = Number(masaSimpan);

    if (!kode || !nama) {
      setError('Kode produk dan nama produk wajib diisi.');
      return;
    }
    if (!Number.isInteger(hari) || hari <= 0) {
      setError('Masa simpan harus berupa angka bulat lebih dari 0 hari.');
      return;
    }

    const templatePayload: TemplateMaterialItem[] = [];
    const seenKeys = new Set<string>();
    for (let i = 0; i < templateRows.length; i += 1) {
      const row = templateRows[i];
      if (!row.kode_material.trim()) {
        setError(`Pilih material pada baris template #${i + 1} atau hapus baris kosong.`);
        return;
      }
      const qty = Number(row.jumlah_per_pcs.replace(',', '.'));
      if (!Number.isFinite(qty) || qty <= 0) {
        setError(`Jumlah per resep pada baris template #${i + 1} harus lebih dari 0.`);
        return;
      }
      const key = `${row.jenis}:${row.kode_material}`;
      if (seenKeys.has(key)) {
        setError(`Material ${row.kode_material} tidak boleh duplikat dalam satu template.`);
        return;
      }
      seenKeys.add(key);
      templatePayload.push({
        jenis: row.jenis,
        kode_material: row.kode_material.trim(),
        jumlah_per_pcs: qty,
      });
    }

    setSubmitting(true);
    try {
      if (editingKode) {
        await updateProduct(editingKode, {
          nama_produk: nama,
          masa_simpan_hari: hari,
          template_material: templatePayload,
        });
        setMessage(`Produk ${editingKode} dan template materialnya berhasil diperbarui.`);
      } else {
        await createProduct({
          kode_produk: kode,
          nama_produk: nama,
          masa_simpan_hari: hari,
          template_material: templatePayload,
        });
        setMessage(`Produk ${kode} berhasil ditambahkan.`);
      }
      resetForm();
      await loadProducts();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan data produk ke server.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleDelete(produk: MasterProduk) {
    setDeleteError(null);
    setError(null);
    setMessage(null);
    setDeleteTarget(produk);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeletingKode(deleteTarget.kode_produk);
    setDeleteError(null);
    try {
      await deleteProduct(deleteTarget.kode_produk);
      if (editingKode === deleteTarget.kode_produk) resetForm();
      const deletedCode = deleteTarget.kode_produk;
      setDeleteTarget(null);
      setMessage(`Produk ${deletedCode} berhasil dihapus.`);
      await loadProducts();
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'Gagal menghapus produk dari server.',
      );
    } finally {
      setDeleting(false);
      setDeletingKode(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
          Produk
        </h1>
        <p className="mt-1 text-base text-zinc-600">
          {canManageProducts
            ? 'Kelola varian produk beserta masa simpan dan catat pengeluaran produk per batch.'
            : 'Lihat daftar varian produk dan catat pengeluaran produk per batch.'}
        </p>
      </div>

      {/* Tab Navigasi */}
      <div
        role="tablist"
        aria-label="Bagian menu produk"
        className="inline-flex w-full gap-2 rounded-full border border-zinc-200/80 bg-white p-1.5 sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'varian'}
          onClick={() => switchTab('varian')}
          className={`inline-flex min-h-[42px] flex-1 items-center justify-center rounded-full px-5 text-sm font-semibold whitespace-nowrap transition sm:flex-initial sm:text-base ${
            activeTab === 'varian'
              ? 'bg-[#155E3E] text-white'
              : 'text-zinc-600 hover:bg-emerald-50 hover:text-[#155E3E]'
          }`}
        >
          Varian Produk
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'keluar'}
          onClick={() => switchTab('keluar')}
          className={`inline-flex min-h-[42px] flex-1 items-center justify-center rounded-full px-5 text-sm font-semibold whitespace-nowrap transition sm:flex-initial sm:text-base ${
            activeTab === 'keluar'
              ? 'bg-[#155E3E] text-white'
              : 'text-zinc-600 hover:bg-emerald-50 hover:text-[#155E3E]'
          }`}
        >
          Produk Keluar
        </button>
      </div>

      {activeTab === 'varian' ? (
        <div className="space-y-6">
          {/* Form tambah / ubah ringkas (khusus Admin) */}
          {canManageProducts && (
            <section
              ref={formSectionRef}
              className="rounded-3xl border border-zinc-200/80 bg-white p-5 sm:p-8"
            >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-zinc-900">
                {editingKode
                  ? `Ubah ${editingKode} & Template Material`
                  : 'Tambah Varian Produk'}
              </h2>
              {editingKode && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex min-h-[40px] cursor-pointer items-center rounded-full border border-zinc-200 px-4 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
                >
                  Batal ubah
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-5">
              {error && (
                <p
                  role="alert"
                  className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900 sm:text-base"
                >
                  {error}
                </p>
              )}
              {message && (
                <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 sm:text-base">
                  {message}
                </p>
              )}

              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="kode_produk"
                    className="mb-1.5 block text-sm font-semibold text-zinc-900"
                  >
                    Kode produk
                  </label>
                  <input
                    id="kode_produk"
                    type="text"
                    required
                    disabled={Boolean(editingKode)}
                    value={kodeProduk}
                    onChange={(e) => setKodeProduk(e.target.value)}
                    placeholder="CKJ-1000"
                    className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-base text-zinc-900 focus:border-[#155E3E] focus:outline-none disabled:bg-zinc-100 disabled:text-zinc-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="nama_produk"
                    className="mb-1.5 block text-sm font-semibold text-zinc-900"
                  >
                    Nama varian produk
                  </label>
                  <input
                    id="nama_produk"
                    type="text"
                    required
                    value={namaProduk}
                    onChange={(e) => setNamaProduk(e.target.value)}
                    placeholder="Cookies jagung 1 kg"
                    className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-base text-zinc-900 focus:border-[#155E3E] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="masa_simpan_hari"
                    className="mb-1.5 block text-sm font-semibold text-zinc-900"
                  >
                    Masa simpan (hari)
                  </label>
                  <input
                    id="masa_simpan_hari"
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={masaSimpan}
                    onChange={(e) => setMasaSimpan(e.target.value)}
                    className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-base text-zinc-900 focus:border-[#155E3E] focus:outline-none"
                  />
                </div>
              </div>

              {/* Template Material Produksi per 1 resep */}
              <div className="space-y-4 rounded-2xl border border-zinc-200/80 bg-[#F7FAF8] p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
                      <Layers className="h-4 w-4 text-[#155E3E]" aria-hidden="true" />
                      Template Material Produksi (per 1 resep)
                    </h3>
                    <p className="mt-0.5 text-sm text-zinc-600">
                      Atur takaran bahan atau perlengkapan per 1 resep (kemasan dan label dipilih saat mencatat batch) agar otomatis terhitung saat mencatat batch produksi baru.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {produkList.some((p) => (p.template_material?.length ?? 0) > 0) && (
                      <select
                        aria-label="Salin template dari varian lain"
                        value=""
                        onChange={(e) => {
                          if (e.target.value) copyTemplateFromProduct(e.target.value);
                        }}
                        className="min-h-[40px] cursor-pointer rounded-full border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-700 focus:border-[#155E3E] focus:outline-none"
                      >
                        <option value="">Salin dari varian...</option>
                        {produkList
                          .filter((p) => (p.template_material?.length ?? 0) > 0)
                          .map((p) => (
                            <option key={p.kode_produk} value={p.kode_produk}>
                              {p.kode_produk} — {p.nama_produk}
                            </option>
                          ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={addTemplateRow}
                      className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-emerald-200 bg-white px-4 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Tambah Material
                    </button>
                  </div>
                </div>

                {templateRows.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-zinc-300 bg-white/70 px-4 py-4 text-center text-sm text-zinc-500">
                    Belum ada material di template ini. Klik <strong>+ Tambah Material</strong> atau salin dari varian lain supaya batch produksi langsung otomatis terisi.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {templateRows.map((row, index) => {
                      const optionsForJenis = materialOptions.filter(
                        (m) => m.jenis === row.jenis,
                      );
                      const chosen = materialMap.get(
                        `${row.jenis}:${row.kode_material}`,
                      );
                      return (
                        <div
                          key={index}
                          className="grid grid-cols-1 gap-2.5 rounded-2xl border border-zinc-200/80 bg-white p-3 sm:grid-cols-12 sm:items-center"
                        >
                          <div className="sm:col-span-3">
                            <label className="mb-1 block text-xs font-semibold text-zinc-500 sm:hidden">
                              Jenis
                            </label>
                            <select
                              aria-label={`Jenis material baris ${index + 1}`}
                              value={row.jenis}
                              onChange={(e) =>
                                updateTemplateRow(index, 'jenis', e.target.value)
                              }
                              className="min-h-[42px] w-full rounded-2xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none"
                            >
                              {JENIS_MATERIAL_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-5">
                            <label className="mb-1 block text-xs font-semibold text-zinc-500 sm:hidden">
                              Material
                            </label>
                            <select
                              aria-label={`Material baris ${index + 1}`}
                              required
                              value={row.kode_material}
                              onChange={(e) =>
                                updateTemplateRow(
                                  index,
                                  'kode_material',
                                  e.target.value,
                                )
                              }
                              className="min-h-[42px] w-full rounded-2xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none"
                            >
                              <option value="">Pilih {row.jenis}...</option>
                              {optionsForJenis.map((m) => (
                                <option key={m.kode} value={m.kode}>
                                  {m.kode} — {m.nama} ({m.satuan})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-3">
                            <label className="mb-1 block text-xs font-semibold text-zinc-500 sm:hidden">
                              Takaran per 1 resep
                            </label>
                            <div className="relative flex items-center">
                              <input
                                type="number"
                                step="any"
                                min="0.0001"
                                required
                                aria-label={`Jumlah per resep baris ${index + 1}`}
                                value={row.jumlah_per_pcs}
                                onChange={(e) =>
                                  updateTemplateRow(
                                    index,
                                    'jumlah_per_pcs',
                                    e.target.value,
                                  )
                                }
                                placeholder={row.jenis === 'bahan' ? '0.1' : '1'}
                                className="min-h-[42px] w-full rounded-2xl border border-zinc-200 bg-white pl-3 pr-14 text-sm tabular-nums text-zinc-900 focus:border-[#155E3E] focus:outline-none"
                              />
                              <span className="pointer-events-none absolute right-3 text-xs font-medium text-zinc-500">
                                {chosen?.satuan ?? 'unit'}
                              </span>
                            </div>
                          </div>

                          <div className="flex justify-end sm:col-span-1">
                            <button
                              type="button"
                              onClick={() => removeTemplateRow(index)}
                              aria-label={`Hapus baris template ${index + 1}`}
                              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-rose-200 bg-white text-rose-600 transition hover:bg-rose-50"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-base font-semibold text-white transition hover:bg-[#104A31] disabled:opacity-60 sm:w-auto"
                >
                  {submitting
                    ? 'Menyimpan...'
                    : editingKode
                      ? 'Simpan Perubahan'
                      : 'Tambah Produk'}
                </button>
              </div>
            </form>
          </section>
          )}

          {/* Daftar varian produk */}
          <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
            <div className="border-b border-zinc-200/80 px-5 py-4 sm:px-8 sm:py-5">
              <h2 className="text-lg font-semibold text-zinc-900">
                Daftar Varian ({produkList.length})
              </h2>
            </div>

            {loading && produkList.length === 0 ? (
              <p className="px-5 py-10 text-center text-base text-zinc-500 sm:px-8">
                Memuat daftar varian produk...
              </p>
            ) : loadError ? (
              <div
                role="alert"
                className="space-y-3 bg-rose-50 px-5 py-6 text-rose-900 sm:px-8"
              >
                <p className="text-base font-semibold">
                  Gagal memuat daftar varian produk
                </p>
                <p className="text-sm text-rose-800">{loadError}</p>
                <button
                  type="button"
                  onClick={() => void loadProducts()}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-rose-300 bg-white px-5 text-sm font-semibold text-rose-800 hover:bg-rose-100"
                >
                  Coba lagi
                </button>
              </div>
            ) : produkList.length === 0 ? (
              <p className="px-5 py-10 text-center text-base text-zinc-500 sm:px-8">
                {canManageProducts
                  ? 'Belum ada varian produk terdaftar. Tambahkan varian pertama melalui formulir di atas.'
                  : 'Belum ada varian produk terdaftar. Hubungi Admin untuk menambahkan varian produk.'}
              </p>
            ) : (
              <>
                <ul className="divide-y divide-zinc-200/80">
                  {produkList.slice(0, visibleCount).map((produk) => (
                    <li
                      key={produk.kode_produk}
                      className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-8"
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-base font-bold text-zinc-900">
                              {produk.kode_produk}
                            </p>
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                (produk.template_material?.length ?? 0) > 0
                                  ? 'border-emerald-200 bg-emerald-50 text-[#155E3E]'
                                  : 'border-zinc-200 bg-zinc-50 text-zinc-500'
                              }`}
                            >
                              {(produk.template_material?.length ?? 0) > 0
                                ? `Template: ${produk.template_material?.length} material`
                                : 'Belum ada template'}
                            </span>
                          </div>
                          <p className="text-base text-zinc-700">
                            {produk.nama_produk}
                          </p>
                          <p className="mt-0.5 text-sm text-zinc-500">
                            Masa simpan:{' '}
                            <span className="font-medium tabular-nums text-zinc-900">
                              {produk.masa_simpan_hari} hari
                            </span>
                            {produk._count !== undefined
                              ? ` · ${produk._count.batch} batch`
                              : ''}
                          </p>
                        </div>

                        {(produk.template_material?.length ?? 0) > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {produk.template_material!.map((tpl) => {
                              const info = materialMap.get(
                                `${tpl.jenis}:${tpl.kode_material}`,
                              );
                              return (
                                <span
                                  key={`${tpl.jenis}-${tpl.kode_material}`}
                                  className="inline-flex items-center rounded-full border border-zinc-200/80 bg-[#F7FAF8] px-3 py-1 text-xs font-medium text-zinc-700"
                                >
                                  {info?.nama ?? tpl.kode_material}:{' '}
                                  <strong className="ml-1 font-semibold tabular-nums text-zinc-900">
                                    {formatNumberId(tpl.jumlah_per_pcs)}{' '}
                                    {info?.satuan ?? 'unit'}
                                  </strong>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {canManageProducts && (
                        <div className="flex shrink-0 gap-2">
                          <button
                            type="button"
                            onClick={() => startEdit(produk)}
                            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-full border border-emerald-200 bg-white px-5 text-sm font-semibold text-[#155E3E] transition hover:bg-emerald-50 sm:flex-initial sm:text-base"
                          >
                            Ubah &amp; Template
                          </button>
                          <button
                            type="button"
                            disabled={deletingKode === produk.kode_produk}
                            onClick={() => handleDelete(produk)}
                            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-full border border-rose-200 bg-white px-5 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60 sm:flex-initial sm:text-base"
                          >
                            {deletingKode === produk.kode_produk
                              ? 'Menghapus...'
                              : 'Hapus'}
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                <ShowMoreControl
                  shownCount={Math.min(visibleCount, produkList.length)}
                  totalCount={produkList.length}
                  pageSize={PAGE_SIZE}
                  itemLabel="varian produk"
                  onShowMore={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  onShowLess={() => setVisibleCount(PAGE_SIZE)}
                />
              </>
            )}
          </section>
        </div>
      ) : (
        <ProdukKeluarSection />
      )}

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget
            ? `Hapus produk ${deleteTarget.nama_produk}?`
            : 'Hapus produk?'
        }
        description={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus varian ${deleteTarget.kode_produk} (${deleteTarget.nama_produk})?`
            : ''
        }
        loading={deleting}
        error={deleteError}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

export default function ProdukPage() {
  return (
    <AppShell allowedRoles={['ADMIN', 'OPERATOR', 'PENGURUS']}>
      <Suspense
        fallback={
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-10 text-center text-base text-zinc-500">
            Memuat halaman produk...
          </div>
        }
      >
        <ProdukPageContent />
      </Suspense>
    </AppShell>
  );
}
