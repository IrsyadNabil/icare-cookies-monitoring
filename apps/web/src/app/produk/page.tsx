'use client';

import { FormEvent, useEffect, useState } from 'react';
import { AppNav } from '@/components/AppNav';
import {
  loadLocalProduk,
  type MasterProduk,
  PRODUK_OPTIONS,
  saveLocalProduk,
} from '@/lib/batches';

export default function MasterProdukPage() {
  const [produkList, setProdukList] = useState<MasterProduk[]>(PRODUK_OPTIONS);
  const [editingKode, setEditingKode] = useState<string | null>(null);

  const [kodeProduk, setKodeProduk] = useState('');
  const [namaProduk, setNamaProduk] = useState('');
  const [masaSimpan, setMasaSimpan] = useState('30');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setProdukList(loadLocalProduk());
  }, []);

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

  return (
    <div className="min-h-screen bg-[#F5F7F5]">
      <AppNav />

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            Master Produk
          </h1>
          <p className="mt-1 text-base text-zinc-600">
            Atur varian cookies jagung beserta masa simpan (hari) untuk
            perhitungan tanggal expired otomatis.
          </p>
        </div>

        {/* Catatan jujur soal penyimpanan sementara */}
        <p className="rounded-2xl border border-zinc-200/80 bg-white px-5 py-3.5 text-sm text-zinc-600">
          Perubahan pada halaman ini disimpan sementara di browser sambil
          menunggu endpoint <code className="font-mono">/products</code> dari
          backend.
        </p>

        {/* Form tambah / ubah ringkas */}
        <section className="rounded-3xl border border-zinc-200/80 bg-white p-6 sm:p-8">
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
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-emerald-700 px-6 text-base font-semibold text-white transition hover:bg-emerald-800 sm:w-auto"
              >
                {editingKode ? 'Simpan Perubahan' : 'Tambah Produk'}
              </button>
            </div>
          </form>
        </section>

        {/* Daftar varian produk */}
        <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
          <div className="border-b border-zinc-200/80 px-6 py-5 sm:px-8">
            <h2 className="text-lg font-semibold text-zinc-900">
              Daftar Varian ({produkList.length})
            </h2>
          </div>

          <ul className="divide-y divide-zinc-200/80">
            {produkList.map((produk) => (
              <li
                key={produk.kode_produk}
                className="flex flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8"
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

                <button
                  type="button"
                  onClick={() => startEdit(produk)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-emerald-200 bg-white px-5 text-base font-medium text-emerald-800 transition hover:bg-emerald-50 sm:w-auto"
                >
                  Ubah
                </button>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
