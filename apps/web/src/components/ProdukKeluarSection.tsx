'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useKonfirmasi } from '@/components/Konfirmasi';
import { useSessionQuery } from '@/features/auth';
import { ShowMoreControl } from '@/components/ShowMoreControl';
import {
  TUJUAN_KELUAR,
  createProdukKeluar,
  fetchBatchSisa,
  fetchProdukKeluar,
  formatDateId,
  type BatchSisaRow,
  type ProdukKeluarRow,
} from '@/lib/api';
import { getTodayJakartaIso } from '@/lib/utils';

const PAGE_SIZE = 10;

const field =
  'h-[48px] w-full rounded-xl border border-zinc-300 bg-white px-4 py-0 text-base leading-normal text-zinc-900 focus:border-emerald-600 focus:outline-none';

export function ProdukKeluarSection() {
  const { data: user } = useSessionQuery();
  // Sama dengan hak akses GET /reports/jejak; penolakan tetap dilakukan API
  const bolehJejak = Boolean(user) && user?.peran !== 'OPERATOR';
  const [batches, setBatches] = useState<BatchSisaRow[]>([]);
  const [riwayat, setRiwayat] = useState<ProdukKeluarRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [kode, setKode] = useState('');
  const [idHasilKemasan, setIdHasilKemasan] = useState('');
  const [jumlah, setJumlah] = useState('');
  const [tujuan, setTujuan] = useState<string>('penjualan');
  const [tanggal, setTanggal] = useState(getTodayJakartaIso);
  const [keterangan, setKeterangan] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [filterBatch, setFilterBatch] = useState('');
  const [filterVarian, setFilterVarian] = useState('');
  const bolehCatat = Boolean(user) && user?.peran !== 'PEMBINA';
  const [riwayatVisible, setRiwayatVisible] = useState(PAGE_SIZE);

  const { konfirmasi, dialogKonfirmasi } = useKonfirmasi();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [b, r] = await Promise.all([fetchBatchSisa(), fetchProdukKeluar()]);
      setBatches(b);
      setRiwayat(r);
      const available = b.filter((x) => x.sisa > 0);
      setKode((cur) => {
        if (cur && available.some((x) => x.kode_batch === cur)) {
          return cur;
        }
        return (
          available.find((x) => x.status !== 'Expired')?.kode_batch ??
          available[0]?.kode_batch ??
          ''
        );
      });
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data stok batch dan riwayat produk keluar.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const terpilih = batches.find((b) => b.kode_batch === kode && b.sisa > 0);
  const varianList = terpilih?.hasil_kemasan ?? [];
  const hasMultiVarian = varianList.length > 0;
  const selectedVarian = hasMultiVarian
    ? varianList.find((v) => String(v.id) === idHasilKemasan && v.sisa > 0)
    : undefined;
  const maxJumlah = selectedVarian
    ? selectedVarian.sisa
    : terpilih && terpilih.sisa > 0
      ? terpilih.sisa
      : undefined;
  const isBatchExpired = Boolean(
    terpilih &&
      (terpilih.status === 'Expired' || tanggal > terpilih.tanggal_expired),
  );

  useEffect(() => {
    if (!terpilih || !terpilih.hasil_kemasan?.length) {
      setIdHasilKemasan('');
      return;
    }
    const available = terpilih.hasil_kemasan.filter((v) => v.sisa > 0);
    setIdHasilKemasan((cur) => {
      if (cur && available.some((v) => String(v.id) === cur)) return cur;
      return available[0] ? String(available[0].id) : '';
    });
  }, [terpilih]);

  useEffect(() => {
    if (isBatchExpired && tujuan !== 'rusak') {
      setTujuan('rusak');
    }
  }, [isBatchExpired, tujuan]);

  const namaVarian = new Map(batches.map((b) => [b.kode_batch, b.nama_produk]));
  const semuaNamaVarian = [
    ...new Set([
      ...namaVarian.values(),
      ...batches.flatMap((b) => (b.hasil_kemasan ?? []).map((h) => h.nama_produk)),
      ...riwayat.map((r) => r.nama_varian).filter((v): v is string => Boolean(v)),
    ]),
  ];
  const tersaring = riwayat.filter((r) => {
    const varianLabel = r.nama_varian ?? namaVarian.get(r.kode_batch);
    return (
      (!filterBatch || r.kode_batch === filterBatch) &&
      (!filterVarian || varianLabel === filterVarian)
    );
  });
  const totalPerTujuan = TUJUAN_KELUAR.map((t) => ({
    tujuan: t,
    jumlah: tersaring.filter((r) => r.tujuan === t).reduce((a, r) => a + r.jumlah, 0),
  }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);
    const keteranganFinal =
      isBatchExpired && !keterangan.trim()
        ? `Pemusnahan produk kedaluwarsa (tanggal kedaluwarsa ${formatDateId(terpilih!.tanggal_expired)})`
        : keterangan;
    const setuju = await konfirmasi({
      judul: isBatchExpired
        ? 'Catat pemusnahan produk kedaluwarsa?'
        : 'Simpan produk keluar?',
      rincian: [
        ['Batch', kode],
        ...(selectedVarian
          ? [['Varian kemasan', selectedVarian.nama_produk] as [string, string]]
          : []),
        ['Jumlah', `${Number(jumlah)} ${selectedVarian ? 'kemasan' : 'pcs'}`],
        ['Tujuan', isBatchExpired ? 'rusak (pemusnahan)' : tujuan],
        ['Tanggal', formatDateId(tanggal)],
        ...(keteranganFinal.trim() ? [['Keterangan', keteranganFinal.trim()] as [string, string]] : []),
      ],
    });
    if (!setuju) return;
    setSubmitting(true);
    try {
      await createProdukKeluar({
        tanggal,
        kode_batch: kode,
        jumlah: Number(jumlah),
        tujuan: isBatchExpired ? 'rusak' : tujuan,
        keterangan: keteranganFinal,
        id_hasil_kemasan: selectedVarian ? selectedVarian.id : undefined,
      });
      setOk('Produk keluar tersimpan.');
      setJumlah('');
      setKeterangan('');
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan produk keluar.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {dialogKonfirmasi}

      {/* Form Produk Keluar */}
      {bolehCatat && (
      <form
        onSubmit={submit}
        className="w-full space-y-5 rounded-3xl border border-zinc-200/80 bg-white p-5 sm:p-8"
      >
        <div>
          <h2 className="text-lg font-bold text-zinc-900">
            Catat Pengeluaran Baru
          </h2>
          <p className="mt-1 text-base text-zinc-600">
            Batch dengan tanggal kedaluwarsa terdekat muncul paling atas.
          </p>
        </div>

        <label className="block space-y-1.5 text-base font-semibold text-zinc-800">
          <span>Batch (tanggal kedaluwarsa terdekat di atas)</span>
          <select
            className={field}
            value={kode}
            onChange={(e) => setKode(e.target.value)}
            required
          >
            <option value="" disabled>
              Pilih batch
            </option>
            {batches
              .filter((b) => b.sisa > 0)
              .map((b) => (
                <option key={b.kode_batch} value={b.kode_batch}>
                  {b.kode_batch} ·{' '}
                  {b.hasil_kemasan && b.hasil_kemasan.length > 1
                    ? `${b.hasil_kemasan.length} varian · `
                    : ''}
                  sisa {b.sisa} {b.hasil_kemasan?.length ? 'kemasan' : 'pcs'} · tanggal kedaluwarsa {formatDateId(b.tanggal_expired)}
                  {b.status === 'Expired' ? ' · KEDALUWARSA' : ''}
                </option>
              ))}
          </select>
        </label>

        {hasMultiVarian && (
          <label className="block space-y-1.5 text-base font-semibold text-zinc-800">
            <span>Varian kemasan</span>
            <select
              className={field}
              value={idHasilKemasan}
              onChange={(e) => setIdHasilKemasan(e.target.value)}
              required
            >
              <option value="" disabled>
                Pilih varian kemasan
              </option>
              {varianList
                .filter((v) => v.sisa > 0)
                .map((v) => (
                  <option key={v.id} value={String(v.id)}>
                    {v.nama_produk} · sisa {v.sisa} kemasan
                  </option>
                ))}
            </select>
          </label>
        )}

        {isBatchExpired && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            Batch <strong>{terpilih?.kode_batch}</strong> sudah{' '}
            <strong>kedaluwarsa</strong> (tanggal kedaluwarsa{' '}
            {terpilih ? formatDateId(terpilih.tanggal_expired) : '-'}). Batch
            kedaluwarsa dilarang dijual/diberikan dan hanya bisa dikeluarkan
            dengan tujuan <strong>rusak (pemusnahan)</strong>.
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5 text-base font-semibold text-zinc-800">
            <span>Jumlah ({selectedVarian ? 'kemasan' : 'pcs'})</span>
            <input
              className={field}
              type="number"
              min={1}
              max={maxJumlah}
              value={jumlah}
              onChange={(e) => setJumlah(e.target.value)}
              placeholder="Contoh: 10"
              required
            />
          </label>
          <label className="block space-y-1.5 text-base font-semibold text-zinc-800">
            <span>Tujuan</span>
            <select
              className={field}
              value={tujuan}
              onChange={(e) => setTujuan(e.target.value)}
            >
              {TUJUAN_KELUAR.map((t) => (
                <option
                  key={t}
                  value={t}
                  disabled={isBatchExpired && t !== 'rusak'}
                >
                  {t}
                  {isBatchExpired && t === 'rusak'
                    ? ' (pemusnahan kedaluwarsa)'
                    : ''}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5 text-base font-semibold text-zinc-800">
            <span>Tanggal</span>
            <input
              className={field}
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              required
            />
          </label>
          <label className="block space-y-1.5 text-base font-semibold text-zinc-800">
            <span>
              Keterangan{' '}
              <span className="font-normal text-zinc-500">(opsional)</span>
            </span>
            <input
              className={field}
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Misal: pembeli / acara"
            />
          </label>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-base font-medium text-rose-800"
          >
            {error}
          </p>
        )}
        {ok && (
          <p
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-base font-medium text-emerald-800"
          >
            {ok}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || loading || !kode}
          className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#155E3E] px-6 text-base font-semibold text-white transition hover:bg-[#104A31] disabled:opacity-60 sm:w-auto"
        >
          {submitting ? 'Menyimpan...' : 'Simpan Produk Keluar'}
        </button>
      </form>
      )}

      {loadError && (
        <div
          role="alert"
          className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-rose-900"
        >
          <p className="text-base font-semibold">
            Gagal memuat data produk keluar
          </p>
          <p className="mt-1 text-sm text-rose-800">{loadError}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-4 inline-flex min-h-[44px] items-center rounded-full border border-rose-300 bg-white px-5 text-sm font-semibold text-rose-800 hover:bg-rose-100"
          >
            Coba lagi
          </button>
        </div>
      )}

      {loading && batches.length === 0 && riwayat.length === 0 ? (
        <div className="rounded-3xl border border-zinc-200/80 bg-white p-10 text-center text-base text-zinc-500">
          Memuat data stok batch dan riwayat produk keluar...
        </div>
      ) : !loadError ? (
        <>

      {/* Riwayat Produk Keluar */}
      <section className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
        <div className="border-b border-zinc-200/80 px-5 py-4 sm:px-6">
          <h2 className="text-lg font-bold text-zinc-900">
            Riwayat Produk Keluar
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <select
              aria-label="Filter varian produk"
              className={field}
              value={filterVarian}
              onChange={(e) => {
                setFilterVarian(e.target.value);
                setFilterBatch('');
                setRiwayatVisible(PAGE_SIZE);
              }}
            >
              <option value="">Semua varian produk</option>
              {semuaNamaVarian.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            <select
              aria-label="Filter batch"
              className={field}
              value={filterBatch}
              onChange={(e) => {
                setFilterBatch(e.target.value);
                setRiwayatVisible(PAGE_SIZE);
              }}
            >
              <option value="">Semua batch</option>
              {batches
                .filter(
                  (b) =>
                    !filterVarian ||
                    b.nama_produk === filterVarian ||
                    (b.hasil_kemasan ?? []).some((h) => h.nama_produk === filterVarian),
                )
                .map((b) => (
                  <option key={b.kode_batch} value={b.kode_batch}>{b.kode_batch}</option>
                ))}
            </select>
          </div>
          <p className="mt-3 text-sm text-zinc-600">
            {totalPerTujuan.map((t) => `${t.tujuan[0].toUpperCase()}${t.tujuan.slice(1)}: ${t.jumlah} pcs`).join(', ')}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-base">
            <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs font-semibold uppercase tracking-wider text-zinc-600">
              <tr>
                <th className="px-6 py-4 text-center">Tanggal</th>
                <th className="px-4 py-4 text-center">Batch</th>
                <th className="px-4 py-4 text-center">Varian</th>
                <th className="px-4 py-4 text-center">Jumlah</th>
                <th className="px-4 py-4 text-center">Tujuan</th>
                <th className="px-6 py-4 text-center">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {tersaring.slice(0, riwayatVisible).map((r) => (
                <tr key={r.id} className="transition hover:bg-emerald-50/35">
                  <td className="px-6 py-4 text-base tabular-nums text-zinc-600">
                    {formatDateId(r.tanggal)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 font-mono font-semibold text-zinc-900">
                    {bolehJejak ? (
                      <Link
                        className="inline-flex min-h-[44px] items-center text-[#155E3E] hover:underline"
                        href={`/batch/${encodeURIComponent(r.kode_batch)}?from=produk-keluar`}
                      >
                        {r.kode_batch}
                      </Link>
                    ) : (
                      r.kode_batch
                    )}
                  </td>
                  <td className="px-4 py-4 text-zinc-700">
                    {r.nama_varian ?? namaVarian.get(r.kode_batch) ?? '—'}
                  </td>
                  <td className="px-4 py-4 text-right font-bold tabular-nums text-zinc-900">
                    {r.jumlah}
                  </td>
                  <td className="px-4 py-4 capitalize text-zinc-700">
                    {r.tujuan}
                  </td>
                  <td className="px-6 py-4 text-zinc-600">
                    {r.keterangan || '—'}
                  </td>
                </tr>
              ))}
              {tersaring.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-8 text-center text-zinc-500"
                  >
                    Belum ada riwayat produk keluar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <ShowMoreControl
          shownCount={Math.min(riwayatVisible, tersaring.length)}
          totalCount={tersaring.length}
          pageSize={PAGE_SIZE}
          itemLabel="riwayat produk keluar"
          onShowMore={() => setRiwayatVisible((prev) => prev + PAGE_SIZE)}
          onShowLess={() => setRiwayatVisible(PAGE_SIZE)}
        />
      </section>
        </>
      ) : null}
    </div>
  );
}
