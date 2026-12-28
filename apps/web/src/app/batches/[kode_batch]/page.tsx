'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { StatusBadge } from '@/components/StatusBadge';
import {
  type BatchProduksi,
  deleteBatch,
  fetchBatchDetail,
  formatTanggalID,
  updateBatchHasil,
} from '@/lib/batches';

export default function BatchDetailPage() {
  const params = useParams<{ kode_batch: string }>();
  const router = useRouter();
  const kodeBatch = decodeURIComponent(params.kode_batch);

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

  async function handleSaveHasil(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    setSaveError(null);
    try {
      const updated = await updateBatchHasil(kodeBatch, {
        jumlah_diproduksi: Number(jumlahDiproduksi),
        jumlah_reject: Number(jumlahReject || 0),
        catatan: catatan.trim() || null,
      });
      setBatch(updated);
      setSaveMessage('Hasil produksi berhasil diperbarui.');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Gagal memperbarui hasil.',
      );
    } finally {
      setSaving(false);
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
      router.push('/batches');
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
            href="/batches"
            className="inline-flex min-h-[44px] items-center text-base font-medium text-zinc-600 hover:text-zinc-900"
          >
            ← Kembali ke Batch Produksi
          </Link>
        </div>

        {loading ? (
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-10 text-center text-base text-zinc-500">
            Memuat detail batch...
          </div>
        ) : error || !batch ? (
          <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-base text-rose-900">
            {error ?? 'Batch tidak ditemukan.'}
          </div>
        ) : (
          <>
            {/* Ringkasan utama & angka produksi */}
            <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
              <div className="flex flex-col gap-4 border-b border-zinc-200/80 p-6 sm:flex-row sm:items-start sm:justify-between sm:p-8">
                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-zinc-500">
                    {batch.produk?.nama_produk ?? batch.kode_produk}
                  </p>
                  <h1 className="font-mono text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
                    {batch.kode_batch}
                  </h1>
                  <p className="text-base text-zinc-700">
                    Produksi {formatTanggalID(batch.tanggal_produksi)} · Expired{' '}
                    <span className="font-semibold text-zinc-900">
                      {formatTanggalID(batch.tanggal_expired)}
                    </span>{' '}
                    (
                    {batch.sisa_hari < 0
                      ? `lewat ${Math.abs(batch.sisa_hari)} hari`
                      : `${batch.sisa_hari} hari lagi`}
                    )
                  </p>
                  <p className="text-sm text-zinc-500">
                    Pelaksana: {batch.pelaksana}
                  </p>
                </div>
                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <StatusBadge status={batch.status} />
                  <button
                    type="button"
                    onClick={() => void handleDeleteBatch()}
                    disabled={
                      deleting ||
                      (batch.material?.length ?? 0) > 0 ||
                      (batch.keluar?.length ?? 0) > 0
                    }
                    title={
                      (batch.material?.length ?? 0) > 0 ||
                      (batch.keluar?.length ?? 0) > 0
                        ? 'Batch yang memiliki riwayat tidak dapat dihapus.'
                        : undefined
                    }
                    className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {deleting ? 'Menghapus...' : 'Hapus Batch'}
                  </button>
                  {((batch.material?.length ?? 0) > 0 ||
                    (batch.keluar?.length ?? 0) > 0) && (
                    <p className="max-w-56 text-right text-xs text-zinc-500">
                      Tidak dapat dihapus karena memiliki riwayat pemakaian material atau produk keluar.
                    </p>
                  )}
                </div>
              </div>

              {saveError && (
                <p role="alert" className="border-b border-rose-200 bg-rose-50 px-6 py-3 text-sm text-rose-900 sm:px-8">
                  {saveError}
                </p>
              )}

              <dl className="grid grid-cols-2 divide-y divide-zinc-200/80 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                <div className="p-5 sm:p-6">
                  <dt className="text-sm text-zinc-500">Diproduksi</dt>
                  <dd className="mt-1 text-3xl font-bold tabular-nums text-zinc-900">
                    {batch.jumlah_diproduksi}
                  </dd>
                </div>
                <div className="border-l border-zinc-200/80 p-5 sm:border-l-0 sm:p-6">
                  <dt className="text-sm text-zinc-500">Keluar</dt>
                  <dd className="mt-1 text-3xl font-bold tabular-nums text-zinc-900">
                    {batch.total_keluar}
                  </dd>
                </div>
                <div className="p-5 sm:p-6">
                  <dt className="text-sm text-zinc-500">Sisa Stok</dt>
                  <dd className="mt-1 text-3xl font-bold tabular-nums text-zinc-900">
                    {batch.sisa_stok}
                  </dd>
                </div>
                <div className="border-l border-zinc-200/80 p-5 sm:border-l-0 sm:p-6">
                  <dt className="text-sm text-zinc-500">Reject</dt>
                  <dd className="mt-1 text-3xl font-bold tabular-nums text-rose-700">
                    {batch.jumlah_reject}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Rincian pemakaian material (D-09) */}
            <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
              <div className="border-b border-zinc-200/80 px-6 py-5 sm:px-8">
                <h2 className="text-lg font-semibold text-zinc-900">
                  Pemakaian Material (Ketertelusuran D-09)
                </h2>
              </div>

              {!batch.material || batch.material.length === 0 ? (
                <p className="px-6 py-6 text-base text-zinc-500 sm:px-8">
                  Belum ada catatan pemakaian material pada batch ini.
                </p>
              ) : (
                <>
                  {/* HP */}
                  <ul className="divide-y divide-zinc-200/80 md:hidden">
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
                  <div className="hidden overflow-x-auto md:block">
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
              <div className="border-b border-zinc-200/80 px-6 py-5 sm:px-8">
                <h2 className="text-lg font-semibold text-zinc-900">
                  Riwayat Produk Keluar
                </h2>
              </div>

              {!batch.keluar || batch.keluar.length === 0 ? (
                <p className="px-6 py-6 text-base text-zinc-500 sm:px-8">
                  Belum ada produk keluar dari batch ini.
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-zinc-200/80 md:hidden">
                    {batch.keluar.map((k) => (
                      <li key={k.id} className="space-y-1 px-6 py-4">
                        <div className="flex items-center justify-between">
                          <span className="text-base font-semibold text-zinc-900">
                            {k.jumlah} pcs
                          </span>
                          <span className="text-sm capitalize text-zinc-500">
                            {k.tujuan}
                          </span>
                        </div>
                        <p className="text-sm text-zinc-600">
                          {formatTanggalID(k.tanggal)}
                          {k.keterangan ? ` · ${k.keterangan}` : ''}
                        </p>
                      </li>
                    ))}
                  </ul>

                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-base">
                      <thead className="border-b border-zinc-200/80 text-sm text-zinc-500">
                        <tr>
                          <th className="px-6 py-3.5 font-medium sm:px-8">
                            Tanggal
                          </th>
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
                        {batch.keluar.map((k) => (
                          <tr key={k.id}>
                            <td className="px-6 py-3.5 text-zinc-700 sm:px-8">
                              {formatTanggalID(k.tanggal)}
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
                {saveError && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-base text-rose-900">
                    {saveError}
                  </p>
                )}

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="edit_diproduksi"
                      className="mb-1.5 block text-base font-medium text-zinc-900"
                    >
                      Jumlah diproduksi (pcs)
                    </label>
                    <input
                      id="edit_diproduksi"
                      type="number"
                      min={1}
                      required
                      value={jumlahDiproduksi}
                      onChange={(e) => setJumlahDiproduksi(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
                    />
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
                      className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none"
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
                    className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-emerald-700 px-6 text-base font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60 sm:w-auto"
                  >
                    {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </button>
                </div>
              </form>
            </section>
          </>
        )}
      </div>

      <ConfirmDeleteDialog
        open={confirmDeleteOpen}
        title={batch ? `Hapus batch ${batch.kode_batch}?` : 'Hapus batch?'}
        description={
          batch
            ? `Apakah Anda yakin ingin menghapus batch ${batch.kode_batch}? Riwayat penghapusan akan dicatat otomatis.`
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
    </AppShell>
  );
}
