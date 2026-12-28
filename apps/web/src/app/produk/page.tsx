'use client';

import { FormEvent, Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { ProdukKeluarSection } from '@/components/ProdukKeluarSection';
import { ShowMoreControl } from '@/components/ShowMoreControl';
import { fetchBatches } from '@/lib/batches';
import {
  loadLocalProduk,
  type MasterProduk,
  PRODUK_OPTIONS,
  saveLocalProduk,
} from '@/lib/batches';

type ProdukTab = 'varian' | 'keluar';
const PAGE_SIZE = 10;

function ProdukPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab: ProdukTab =
    searchParams.get('tab') === 'keluar' ? 'keluar' : 'varian';

  const [activeTab, setActiveTab] = useState<ProdukTab>(initialTab);
  const [produkList, setProdukList] = useState<MasterProduk[]>(PRODUK_OPTIONS);
  const [editingKode, setEditingKode] = useState<string | null>(null);

  const [kodeProduk, setKodeProduk] = useState('');
  const [namaProduk, setNamaProduk] = useState('');
  const [masaSimpan, setMasaSimpan] = useState('30');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MasterProduk | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setProdukList(loadLocalProduk());
  }, []);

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
    setError(null);
  }

  function startEdit(produk: MasterProduk) {
    setEditingKode(produk.kode_produk);
    setKodeProduk(produk.kode_produk);
    setNamaProduk(produk.nama_produk);
    setMasaSimpan(String(produk.masa_simpan_hari));
    setError(null);
    setMessage(null);
  }

  function handleSubmit(e: FormEvent) {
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

    if (editingKode) {
      const updated = produkList.map((item) =>
        item.kode_produk === editingKode
          ? { kode_produk: editingKode, nama_produk: nama, masa_simpan_hari: hari }
          : item,
      );
      setProdukList(updated);
      saveLocalProduk(updated);
      setMessage(`Produk ${editingKode} berhasil diperbarui.`);
      resetForm();
      return;
    }

    if (produkList.some((p) => p.kode_produk === kode)) {
      setError(`Kode produk ${kode} sudah ada.`);
      return;
    }

    const updated = [
      ...produkList,
      { kode_produk: kode, nama_produk: nama, masa_simpan_hari: hari },
    ];
    setProdukList(updated);
    saveLocalProduk(updated);
    setMessage(`Produk ${kode} berhasil ditambahkan.`);
    resetForm();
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
    setDeleteError(null);
    try {
      const batches = await fetchBatches({
        kode_produk: deleteTarget.kode_produk,
      });
      if (batches.length > 0) {
        setDeleteError(
          `Produk ${deleteTarget.kode_produk} tidak dapat dihapus karena masih digunakan oleh ${batches.length} batch produksi.`,
        );
        return;
      }

      const updated = produkList.filter(
        (item) => item.kode_produk !== deleteTarget.kode_produk,
      );
      setProdukList(updated);
      saveLocalProduk(updated);
      if (editingKode === deleteTarget.kode_produk) resetForm();
      const deletedCode = deleteTarget.kode_produk;
      setDeleteTarget(null);
      setMessage(`Produk ${deletedCode} berhasil dihapus.`);
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'Gagal memeriksa relasi batch sebelum menghapus produk.',
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
          Produk
        </h1>
        <p className="mt-1 text-base text-zinc-600">
          Kelola varian produk beserta masa simpan dan catat pengeluaran produk
          per batch.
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
          {/* Form tambah / ubah ringkas */}
          <section className="rounded-3xl border border-zinc-200/80 bg-white p-5 sm:p-8">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-zinc-900">
                {editingKode ? `Ubah ${editingKode}` : 'Tambah Varian Produk'}
              </h2>
              {editingKode && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex min-h-[44px] items-center rounded-full px-3 text-base font-medium text-zinc-600 hover:text-zinc-900"
                >
                  Batal ubah
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-5">
              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-base text-rose-900"
                >
                  {error}
                </p>
              )}
              {message && (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-base text-emerald-900">
                  {message}
                </p>
              )}

              <div className="grid gap-5 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="kode_produk"
                    className="mb-1.5 block text-base font-medium text-zinc-900"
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
                    className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 font-mono text-base text-zinc-900 focus:border-emerald-600 focus:outline-none disabled:bg-zinc-100 disabled:text-zinc-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="nama_produk"
                    className="mb-1.5 block text-base font-medium text-zinc-900"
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
                    className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="w-full sm:w-56">
                  <label
                    htmlFor="masa_simpan_hari"
                    className="mb-1.5 block text-base font-medium text-zinc-900"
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
                    className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#155E3E] px-6 text-base font-semibold text-white transition hover:bg-[#104A31] sm:w-auto"
                >
                  {editingKode ? 'Simpan Perubahan' : 'Tambah Produk'}
                </button>
              </div>
            </form>
          </section>

          {/* Daftar varian produk */}
          <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
            <div className="border-b border-zinc-200/80 px-5 py-4 sm:px-8 sm:py-5">
              <h2 className="text-lg font-semibold text-zinc-900">
                Daftar Varian ({produkList.length})
              </h2>
            </div>

            <ul className="divide-y divide-zinc-200/80">
              {produkList.slice(0, visibleCount).map((produk) => (
                <li
                  key={produk.kode_produk}
                  className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8"
                >
                  <div>
                    <p className="font-mono text-base font-bold text-zinc-900">
                      {produk.kode_produk}
                    </p>
                    <p className="text-base text-zinc-700">
                      {produk.nama_produk}
                    </p>
                    <p className="mt-0.5 text-sm text-zinc-500">
                      Masa simpan:{' '}
                      <span className="font-medium tabular-nums text-zinc-900">
                        {produk.masa_simpan_hari} hari
                      </span>
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(produk)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-emerald-200 bg-white px-5 text-base font-medium text-[#155E3E] transition hover:bg-emerald-50 sm:flex-initial"
                    >
                      Ubah
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(produk)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-red-200 bg-white px-5 text-base font-medium text-red-700 transition hover:bg-red-50 sm:flex-initial"
                    >
                      Hapus
                    </button>
                  </div>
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
