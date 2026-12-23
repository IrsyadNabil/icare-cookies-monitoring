'use client';

import { useCallback, useEffect, useState } from 'react';
import { Search, Trash2, X } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import {
  createMasterPerlengkapan,
  createPerlengkapanMasuk,
  createPerlengkapanPenyesuaian,
  deleteMasterPerlengkapan,
  deletePerlengkapanMasuk,
  deletePerlengkapanPenyesuaian,
  fetchPerlengkapan,
  fetchPerlengkapanMasuk,
  fetchPerlengkapanPemakaian,
  fetchPerlengkapanPenyesuaian,
  formatDateId,
  formatNumberId,
  updateMasterPerlengkapan,
  type PenyesuaianPerlengkapanRow,
  type PerlengkapanMasukRow,
  type PerlengkapanMonitoringItem,
  type PerlengkapanMonitoringResponse,
  type RiwayatPemakaianRow,
} from '@/lib/api';

type ActiveModal =
  | null
  | { type: 'masuk'; kode?: string }
  | { type: 'penyesuaian'; kode?: string }
  | { type: 'master'; editItem?: PerlengkapanMonitoringItem };

type HistoryTab = 'masuk' | 'pemakaian' | 'penyesuaian';

function formatKategoriLabel(kategori: string): string {
  if (kategori.toLowerCase() === 'apd/higiene') return 'APD / Higiene';
  if (kategori.toLowerCase() === 'pendukung produksi') {
    return 'Pendukung produksi';
  }
  return kategori;
}

export default function PerlengkapanPage() {
  const [monitoring, setMonitoring] =
    useState<PerlengkapanMonitoringResponse | null>(null);
  const [riwayatMasuk, setRiwayatMasuk] = useState<PerlengkapanMasukRow[]>([]);
  const [riwayatPemakaian, setRiwayatPemakaian] = useState<
    RiwayatPemakaianRow[]
  >([]);
  const [riwayatPenyesuaian, setRiwayatPenyesuaian] = useState<
    PenyesuaianPerlengkapanRow[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [kategori, setKategori] = useState('semua');
  const [search, setSearch] = useState('');
  const [historyTab, setHistoryTab] = useState<HistoryTab>('masuk');
  const [modal, setModal] = useState<ActiveModal>(null);

  const todayIso = new Date().toISOString().slice(0, 10);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [masukKode, setMasukKode] = useState('');
  const [masukTanggal, setMasukTanggal] = useState(todayIso);
  const [masukJumlah, setMasukJumlah] = useState('');
  const [masukCatatan, setMasukCatatan] = useState('');

  const [opnameKode, setOpnameKode] = useState('');
  const [opnameTanggal, setOpnameTanggal] = useState(todayIso);
  const [opnameSelisih, setOpnameSelisih] = useState('');
  const [opnameAlasan, setOpnameAlasan] = useState('');

  const [masterKode, setMasterKode] = useState('');
  const [masterNama, setMasterNama] = useState('');
  const [masterKategori, setMasterKategori] = useState('APD/higiene');
  const [masterSatuan, setMasterSatuan] = useState('pcs');
  const [masterMin, setMasterMin] = useState('20');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mon, masuk, pemakaian, penyesuaian] = await Promise.all([
        fetchPerlengkapan({ kategori, search }),
        fetchPerlengkapanMasuk(),
        fetchPerlengkapanPemakaian(),
        fetchPerlengkapanPenyesuaian(),
      ]);
      setMonitoring(mon);
      setRiwayatMasuk(masuk);
      setRiwayatPemakaian(pemakaian);
      setRiwayatPenyesuaian(penyesuaian);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data perlengkapan dari server.',
      );
    } finally {
      setLoading(false);
    }
  }, [kategori, search]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (typeof window === 'undefined' || !monitoring) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('aksi') === 'masuk') {
      const defaultKode = monitoring.items[0]?.kode_perlengkapan || 'MSK-01';
      setMasukKode(defaultKode);
      setModal({ type: 'masuk', kode: defaultKode });
      window.history.replaceState({}, '', '/perlengkapan');
    }
  }, [monitoring]);

  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModal(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [modal]);

  const openMasukModal = (kode?: string) => {
    const defaultKode =
      kode || monitoring?.items[0]?.kode_perlengkapan || 'MSK-01';
    setMasukKode(defaultKode);
    setMasukTanggal(todayIso);
    setMasukJumlah('');
    setMasukCatatan('');
    setFormError(null);
    setModal({ type: 'masuk', kode: defaultKode });
  };

  const openPenyesuaianModal = (kode?: string) => {
    const defaultKode =
      kode || monitoring?.items[0]?.kode_perlengkapan || 'MSK-01';
    setOpnameKode(defaultKode);
    setOpnameTanggal(todayIso);
    setOpnameSelisih('');
    setOpnameAlasan('');
    setFormError(null);
    setModal({ type: 'penyesuaian', kode: defaultKode });
  };

  const openMasterModal = (editItem?: PerlengkapanMonitoringItem) => {
    if (editItem) {
      setMasterKode(editItem.kode_perlengkapan);
      setMasterNama(editItem.nama_perlengkapan);
      setMasterKategori(editItem.kategori);
      setMasterSatuan(editItem.satuan);
      setMasterMin(String(editItem.stok_minimum));
    } else {
      setMasterKode('');
      setMasterNama('');
      setMasterKategori('APD/higiene');
      setMasterSatuan('pcs');
      setMasterMin('20');
    }
    setFormError(null);
    setModal({ type: 'master', editItem });
  };

  const handleMasukSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const jumlahNum = Number(masukJumlah);
    if (!Number.isFinite(jumlahNum) || jumlahNum <= 0) {
      setFormError('Masukkan jumlah masuk lebih dari 0.');
      return;
    }

    setSubmitting(true);
    try {
      await createPerlengkapanMasuk({
        tanggal: masukTanggal,
        kode_perlengkapan: masukKode,
        jumlah: jumlahNum,
        catatan: masukCatatan.trim() || undefined,
      });
      setModal(null);
      setFeedback('Perlengkapan masuk berhasil dicatat.');
      await loadAll();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan perlengkapan masuk.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePenyesuaianSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const selisihNum = Number(opnameSelisih);
    if (!Number.isFinite(selisihNum) || selisihNum === 0) {
      setFormError('Selisih harus berupa angka positif atau negatif (tidak 0).');
      return;
    }
    if (opnameAlasan.trim().length < 3) {
      setFormError('Alasan penyesuaian wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      await createPerlengkapanPenyesuaian({
        tanggal: opnameTanggal,
        kode_perlengkapan: opnameKode,
        selisih: selisihNum,
        alasan: opnameAlasan.trim(),
      });
      setModal(null);
      setFeedback('Penyesuaian stok (opname) berhasil disimpan.');
      await loadAll();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan penyesuaian stok.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleMasterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const minNum = Number(masterMin);
    if (!masterKode.trim() || !masterNama.trim() || !masterSatuan.trim()) {
      setFormError('Kode, nama, dan satuan perlengkapan wajib diisi.');
      return;
    }
    if (!Number.isFinite(minNum) || minNum < 0) {
      setFormError('Stok minimum harus berupa angka 0 atau lebih.');
      return;
    }

    setSubmitting(true);
    try {
      if (modal?.type === 'master' && modal.editItem) {
        await updateMasterPerlengkapan(modal.editItem.kode_perlengkapan, {
          nama_perlengkapan: masterNama.trim(),
          kategori: masterKategori,
          satuan: masterSatuan.trim(),
          stok_minimum: minNum,
        });
        setFeedback(`Master ${modal.editItem.kode_perlengkapan} berhasil diperbarui.`);
      } else {
        await createMasterPerlengkapan({
          kode_perlengkapan: masterKode.trim().toUpperCase(),
          nama_perlengkapan: masterNama.trim(),
          kategori: masterKategori,
          satuan: masterSatuan.trim(),
          stok_minimum: minNum,
        });
        setFeedback(`Master ${masterKode.trim().toUpperCase()} berhasil ditambahkan.`);
      }
      setModal(null);
      await loadAll();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan master perlengkapan.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteMaster = async (item: PerlengkapanMonitoringItem) => {
    if (
      !window.confirm(
        `Hapus master ${item.kode_perlengkapan}? Penghapusan akan ditolak jika masih ada riwayat stok atau pemakaian.`,
      )
    ) {
      return;
    }
    setActionError(null);
    try {
      await deleteMasterPerlengkapan(item.kode_perlengkapan);
      setFeedback(`Master ${item.kode_perlengkapan} berhasil dihapus.`);
      await loadAll();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal menghapus master perlengkapan.',
      );
    }
  };

  const handleDeleteMasuk = async (row: PerlengkapanMasukRow) => {
    if (
      !window.confirm(
        `Hapus catatan barang masuk #${row.id}? Penghapusan akan ditolak jika membuat stok minus.`,
      )
    ) {
      return;
    }
    setActionError(null);
    try {
      await deletePerlengkapanMasuk(row.id);
      setFeedback(`Catatan barang masuk #${row.id} berhasil dihapus.`);
      await loadAll();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal menghapus catatan barang masuk.',
      );
    }
  };

  const handleDeletePenyesuaian = async (
    row: PenyesuaianPerlengkapanRow,
  ) => {
    if (
      !window.confirm(
        `Hapus penyesuaian stok #${row.id}? Penghapusan akan ditolak jika membuat stok minus.`,
      )
    ) {
      return;
    }
    setActionError(null);
    try {
      await deletePerlengkapanPenyesuaian(row.id);
      setFeedback(`Penyesuaian stok #${row.id} berhasil dihapus.`);
      await loadAll();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal menghapus penyesuaian stok.',
      );
    }
  };

  const allItems = monitoring?.items ?? [];

  return (
    <AppShell modeBadge={monitoring?.mode}>
      <div className="space-y-8">
        {/* Header ringkas: 1 tombol utama hitam */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[#1D1D1F]">
              Perlengkapan
            </h1>
            <p className="mt-2 text-[16px] text-[#6E6E73]">
              Masker, baking paper, handglove, dan headcap produksi.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openMasukModal()}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#155E3E] px-6 text-[16px] font-semibold text-white hover:bg-[#104A31]"
            >
              Catat Barang Masuk
            </button>
            <button
              type="button"
              onClick={() => openPenyesuaianModal()}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-zinc-200/80 bg-white px-4 text-[16px] font-medium text-[#1D1D1F] hover:bg-emerald-50"
            >
              Opname
            </button>
            <button
              type="button"
              onClick={() => openMasterModal()}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-zinc-200/80 bg-white px-4 text-[16px] font-medium text-[#1D1D1F] hover:bg-emerald-50"
            >
              Tambah Master
            </button>
          </div>
        </section>

        {feedback && (
          <div
            role="status"
            className="flex items-center justify-between gap-4 rounded-lg border border-zinc-200/80 px-4 py-3 text-[#1D1D1F]"
          >
            <span className="text-[16px]">{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Tutup pesan"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#6E6E73] hover:bg-emerald-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-800"
          >
            {actionError}
          </div>
        )}

        {/* Baris ringkasan tipis + Filter */}
        <section className="flex flex-col gap-4 border-y border-zinc-200/80 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[14px]">
            <div>
              <span className="text-[#6E6E73]">Total jenis </span>
              <span className="font-semibold tabular-nums text-[#1D1D1F]">
                {monitoring?.summary.totalJenis ?? 0}
              </span>
            </div>
            <div>
              <span className="text-[#6E6E73]">Stok menipis </span>
              <span
                className={`font-semibold tabular-nums ${
                  (monitoring?.summary.stokMenipis ?? 0) > 0
                    ? 'text-[#92400E]'
                    : 'text-[#1D1D1F]'
                }`}
              >
                {monitoring?.summary.stokMenipis ?? 0}
              </span>
            </div>
            <div>
              <span className="text-[#6E6E73]">Habis </span>
              <span
                className={`font-semibold tabular-nums ${
                  (monitoring?.summary.stokHabis ?? 0) > 0
                    ? 'text-rose-700'
                    : 'text-[#1D1D1F]'
                }`}
              >
                {monitoring?.summary.stokHabis ?? 0}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[#6E6E73]"
                aria-hidden="true"
              />
              <label htmlFor="cari-perlengkapan" className="sr-only">
                Cari nama atau kode perlengkapan
              </label>
              <input
                id="cari-perlengkapan"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari perlengkapan..."
                className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 bg-white pl-10 pr-4 text-[16px] text-[#1D1D1F] placeholder:text-[#6E6E73] sm:w-56"
              />
            </div>

            <label htmlFor="filter-kategori" className="sr-only">
              Filter kategori perlengkapan
            </label>
            <select
              id="filter-kategori"
              value={kategori}
              onChange={(e) => setKategori(e.target.value)}
              className="min-h-[44px] rounded-lg border border-zinc-200/80 bg-white px-4 text-[16px] text-[#1D1D1F]"
            >
              <option value="semua">Semua kategori</option>
              <option value="APD/higiene">APD/higiene</option>
              <option value="pendukung produksi">Pendukung produksi</option>
            </select>
          </div>
        </section>

        {error && (
          <section
            role="alert"
            className="rounded-lg border border-zinc-200/80 p-6"
          >
            <p className="text-[16px] font-semibold text-[#B91C1C]">
              Gagal memuat data perlengkapan
            </p>
            <p className="mt-2 text-[16px] text-[#1D1D1F]">{error}</p>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-lg border border-zinc-200/80 bg-white px-4 text-[16px] font-semibold text-[#1D1D1F] hover:bg-emerald-50"
            >
              Coba lagi
            </button>
          </section>
        )}

        {/* Stok Perlengkapan Saat Ini */}
        <section aria-labelledby="heading-stok-perlengkapan" className="space-y-4">
          <h2
            id="heading-stok-perlengkapan"
            className="text-[20px] font-semibold tracking-tight text-[#1D1D1F]"
          >
            Stok saat ini
          </h2>

          {loading && !monitoring ? (
            <p className="py-6 text-[16px] text-[#6E6E73]">
              Memuat stok perlengkapan...
            </p>
          ) : allItems.length === 0 ? (
            <p className="rounded-lg border border-zinc-200/80 p-4 text-[16px] text-[#6E6E73]">
              Tidak ada perlengkapan yang sesuai dengan pencarian.
            </p>
          ) : (
            <>
              {/* Mobile list (375px) */}
              <ul className="divide-y divide-zinc-100 border-y border-zinc-200/80 md:hidden">
                {allItems.map((item) => (
                  <li key={item.kode_perlengkapan} className="py-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[16px] font-semibold text-[#1D1D1F]">
                        {item.nama_perlengkapan}
                      </p>
                      <p className="shrink-0 text-[16px] font-semibold tabular-nums text-[#1D1D1F]">
                        {formatNumberId(item.sisa)} {item.satuan}
                      </p>
                    </div>

                    <div className="mt-1 flex items-baseline justify-between gap-2 text-[14px]">
                      <span className="text-[#6E6E73] tabular-nums">
                        Min {formatNumberId(item.stok_minimum)} {item.satuan} ·{' '}
                        {formatKategoriLabel(item.kategori)}
                      </span>
                      <StatusBadge status={item.status} />
                    </div>

                    <p className="mt-2 text-[14px] tabular-nums text-[#6E6E73]">
                      Masuk {formatNumberId(item.total_masuk)} · Terpakai{' '}
                      {formatNumberId(item.total_terpakai)} · Rusak{' '}
                      {formatNumberId(item.total_rusak)}
                    </p>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openMasukModal(item.kode_perlengkapan)}
                        className="min-h-[44px] flex-1 rounded-lg border border-zinc-200/80 bg-white px-4 text-[14px] font-semibold text-[#1D1D1F] hover:bg-emerald-50"
                      >
                        Masuk
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openPenyesuaianModal(item.kode_perlengkapan)
                        }
                        className="min-h-[44px] flex-1 rounded-lg border border-zinc-200/80 bg-white px-4 text-[14px] font-medium text-[#1D1D1F] hover:bg-emerald-50"
                      >
                        Opname
                      </button>
                      <button
                        type="button"
                        onClick={() => openMasterModal(item)}
                        className="min-h-[44px] rounded-lg border border-zinc-200/80 bg-white px-4 text-[14px] font-medium text-[#6E6E73] hover:bg-emerald-50 hover:text-[#1D1D1F]"
                      >
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMaster(item)}
                        className="min-h-[44px] rounded-lg border border-red-200 bg-white px-4 text-[14px] font-medium text-red-700 hover:bg-red-50"
                      >
                        Hapus
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Desktop table (1440px) */}
              <div className="hidden md:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-zinc-200/80 text-[14px] font-medium text-[#6E6E73]">
                      <th className="py-3 pr-6">Perlengkapan</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">
                        Masuk
                      </th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">
                        Terpakai
                      </th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">
                        Rusak
                      </th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">
                        Sisa
                      </th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">
                        Min
                      </th>
                      <th className="py-3 pl-3 pr-6 whitespace-nowrap">
                        Satuan
                      </th>
                      <th className="py-3 pr-6 whitespace-nowrap">Status</th>
                      <th className="py-3 text-right whitespace-nowrap">
                        Tindakan
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 text-[16px]">
                    {allItems.map((item) => (
                      <tr
                        key={item.kode_perlengkapan}
                        className="align-middle hover:bg-emerald-50/35"
                      >
                        <td className="py-4 pr-6">
                          <div className="font-medium text-[#1D1D1F]">
                            {item.nama_perlengkapan}
                          </div>
                          <div className="text-[14px] text-[#6E6E73]">
                            {formatKategoriLabel(item.kategori)}
                          </div>
                        </td>
                        <td className="py-4 px-3 text-right tabular-nums text-[#6E6E73] whitespace-nowrap">
                          {formatNumberId(item.total_masuk)}
                        </td>
                        <td className="py-4 px-3 text-right tabular-nums text-[#6E6E73] whitespace-nowrap">
                          {formatNumberId(item.total_terpakai)}
                        </td>
                        <td className="py-4 px-3 text-right tabular-nums text-[#6E6E73] whitespace-nowrap">
                          {formatNumberId(item.total_rusak)}
                        </td>
                        <td className="py-4 px-3 text-right font-semibold tabular-nums text-[#1D1D1F] whitespace-nowrap">
                          {formatNumberId(item.sisa)}
                        </td>
                        <td className="py-4 px-3 text-right tabular-nums text-[#6E6E73] whitespace-nowrap">
                          {formatNumberId(item.stok_minimum)}
                        </td>
                        <td className="py-4 pl-3 pr-6 text-[14px] text-[#6E6E73] whitespace-nowrap">
                          {item.satuan}
                        </td>
                        <td className="py-4 pr-6 whitespace-nowrap">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="py-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                openMasukModal(item.kode_perlengkapan)
                              }
                              className="min-h-[44px] rounded-lg border border-zinc-200/80 bg-white px-3 text-[14px] font-semibold text-[#1D1D1F] hover:bg-emerald-50"
                            >
                              Masuk
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openPenyesuaianModal(item.kode_perlengkapan)
                              }
                              className="min-h-[44px] rounded-lg border border-zinc-200/80 bg-white px-3 text-[14px] font-medium text-[#1D1D1F] hover:bg-emerald-50"
                            >
                              Opname
                            </button>
                            <button
                              type="button"
                              onClick={() => openMasterModal(item)}
                              className="min-h-[44px] rounded-lg px-2 text-[14px] font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
                            >
                              Ubah
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteMaster(item)}
                              aria-label={`Hapus master ${item.kode_perlengkapan}`}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-red-200 bg-white px-3 text-[14px] font-medium text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {/* Riwayat Transaksi */}
        <section aria-labelledby="heading-riwayat" className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <h2
              id="heading-riwayat"
              className="text-[20px] font-semibold tracking-tight text-[#1D1D1F]"
            >
              Riwayat transaksi
            </h2>

            <div
              role="tablist"
              aria-label="Jenis riwayat perlengkapan"
              className="flex flex-wrap gap-2"
            >
              {(
                [
                  { key: 'masuk', label: `Masuk (${riwayatMasuk.length})` },
                  {
                    key: 'pemakaian',
                    label: `Pemakaian (${riwayatPemakaian.length})`,
                  },
                  {
                    key: 'penyesuaian',
                    label: `Opname (${riwayatPenyesuaian.length})`,
                  },
                ] as const
              ).map((tab) => {
                const active = historyTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setHistoryTab(tab.key)}
                    className={`min-h-[44px] rounded-lg px-4 text-[14px] font-semibold ${
                      active
                        ? 'border border-[#155E3E] bg-[#155E3E] text-white'
                        : 'border border-zinc-200/80 bg-white text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {historyTab === 'masuk' &&
            (riwayatMasuk.length === 0 ? (
              <p className="rounded-lg border border-zinc-200/80 p-4 text-[16px] text-[#6E6E73]">
                Belum ada riwayat barang masuk.
              </p>
            ) : (
              <>
                <ul className="divide-y divide-zinc-100 border-y border-zinc-200/80 md:hidden">
                  {riwayatMasuk.map((row) => (
                    <li key={row.id} className="py-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[16px] font-semibold text-[#1D1D1F]">
                          {row.nama_perlengkapan}
                        </p>
                        <p className="shrink-0 text-[16px] font-semibold tabular-nums text-[#1D1D1F]">
                          +{formatNumberId(row.jumlah)} {row.satuan}
                        </p>
                      </div>
                      <p className="mt-1 text-[14px] text-[#6E6E73]">
                        {formatDateId(row.tanggal)}
                        {row.catatan ? ` · ${row.catatan}` : ''}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMasuk(row)}
                        className="mt-2 inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-red-200 px-3 text-[14px] font-semibold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Hapus catatan
                      </button>
                    </li>
                  ))}
                </ul>

                <div className="hidden md:block">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-zinc-200/80 text-[14px] font-medium text-[#6E6E73]">
                        <th className="w-[150px] py-3 pr-6 whitespace-nowrap">
                          Tanggal
                        </th>
                        <th className="w-[220px] py-3 pr-6">Perlengkapan</th>
                        <th className="w-[140px] py-3 pr-8 text-right whitespace-nowrap">
                          Jumlah
                        </th>
                        <th className="py-3">Catatan</th>
                        <th className="py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-[16px]">
                      {riwayatMasuk.map((row) => (
                        <tr key={row.id} className="hover:bg-emerald-50/35">
                          <td className="py-4 pr-6 tabular-nums text-[#6E6E73] whitespace-nowrap">
                            {formatDateId(row.tanggal)}
                          </td>
                          <td className="py-4 pr-6 font-medium text-[#1D1D1F]">
                            {row.nama_perlengkapan}
                          </td>
                          <td className="py-4 pr-8 text-right font-semibold tabular-nums text-[#1D1D1F] whitespace-nowrap">
                            +{formatNumberId(row.jumlah)} {row.satuan}
                          </td>
                          <td className="py-4 text-[#6E6E73]">
                            {row.catatan || '-'}
                          </td>
                          <td className="py-4 text-right">
                            <button
                              type="button"
                              onClick={() => void handleDeleteMasuk(row)}
                              aria-label={`Hapus catatan barang masuk #${row.id}`}
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-red-200 px-3 text-[14px] font-semibold text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              Hapus
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ))}

          {historyTab === 'pemakaian' &&
            (riwayatPemakaian.length === 0 ? (
              <p className="rounded-lg border border-zinc-200/80 p-4 text-[16px] text-[#6E6E73]">
                Belum ada riwayat pemakaian dari batch produksi.
              </p>
            ) : (
              <>
                <ul className="divide-y divide-zinc-100 border-y border-zinc-200/80 md:hidden">
                  {riwayatPemakaian.map((row) => (
                    <li key={row.id} className="py-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[16px] font-semibold text-[#1D1D1F]">
                          {row.nama_perlengkapan}
                        </p>
                        <p className="shrink-0 text-[16px] font-semibold tabular-nums text-[#1D1D1F]">
                          {formatNumberId(row.jumlah_terpakai)} {row.satuan}
                        </p>
                      </div>
                      <p className="mt-1 text-[14px] text-[#6E6E73]">
                        {row.kode_batch} · {formatDateId(row.tanggal_produksi)}
                        {row.jumlah_rusak > 0
                          ? ` · Rusak ${formatNumberId(row.jumlah_rusak)}`
                          : ''}
                      </p>
                    </li>
                  ))}
                </ul>

                <div className="hidden md:block">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-zinc-200/80 text-[14px] font-medium text-[#6E6E73]">
                        <th className="w-[170px] py-3 pr-6 whitespace-nowrap">
                          Batch
                        </th>
                        <th className="w-[150px] py-3 pr-6 whitespace-nowrap">
                          Tanggal
                        </th>
                        <th className="py-3 pr-6">Perlengkapan</th>
                        <th className="w-[140px] py-3 px-4 text-right whitespace-nowrap">
                          Terpakai
                        </th>
                        <th className="w-[120px] py-3 pl-4 text-right whitespace-nowrap">
                          Rusak
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-[16px]">
                      {riwayatPemakaian.map((row) => (
                        <tr key={row.id} className="hover:bg-emerald-50/35">
                          <td className="py-4 pr-6 font-medium text-[#1D1D1F] whitespace-nowrap">
                            {row.kode_batch}
                          </td>
                          <td className="py-4 pr-6 tabular-nums text-[#6E6E73] whitespace-nowrap">
                            {formatDateId(row.tanggal_produksi)}
                          </td>
                          <td className="py-4 pr-6 text-[#1D1D1F]">
                            {row.nama_perlengkapan}
                          </td>
                          <td className="py-4 px-4 text-right tabular-nums text-[#1D1D1F] whitespace-nowrap">
                            {formatNumberId(row.jumlah_terpakai)} {row.satuan}
                          </td>
                          <td className="py-4 pl-4 text-right tabular-nums text-[#6E6E73] whitespace-nowrap">
                            {formatNumberId(row.jumlah_rusak)} {row.satuan}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ))}

          {historyTab === 'penyesuaian' &&
            (riwayatPenyesuaian.length === 0 ? (
              <p className="rounded-lg border border-zinc-200/80 p-4 text-[16px] text-[#6E6E73]">
                Belum ada riwayat opname.
              </p>
            ) : (
              <>
                <ul className="divide-y divide-zinc-100 border-y border-zinc-200/80 md:hidden">
                  {riwayatPenyesuaian.map((row) => (
                    <li key={row.id} className="py-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[16px] font-semibold text-[#1D1D1F]">
                          {row.nama_perlengkapan}
                        </p>
                        <p className="shrink-0 text-[16px] font-semibold tabular-nums text-[#1D1D1F]">
                          {row.selisih > 0 ? '+' : ''}
                          {formatNumberId(row.selisih)} {row.satuan}
                        </p>
                      </div>
                      <p className="mt-1 text-[14px] text-[#6E6E73]">
                        {formatDateId(row.tanggal)} · {row.alasan}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleDeletePenyesuaian(row)}
                        className="mt-2 inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-red-200 px-3 text-[14px] font-semibold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Hapus penyesuaian
                      </button>
                    </li>
                  ))}
                </ul>

                <div className="hidden md:block">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-zinc-200/80 text-[14px] font-medium text-[#6E6E73]">
                        <th className="w-[150px] py-3 pr-6 whitespace-nowrap">
                          Tanggal
                        </th>
                        <th className="w-[220px] py-3 pr-6">Perlengkapan</th>
                        <th className="w-[140px] py-3 pr-8 text-right whitespace-nowrap">
                          Selisih
                        </th>
                        <th className="py-3">Alasan</th>
                        <th className="py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-[16px]">
                      {riwayatPenyesuaian.map((row) => (
                        <tr key={row.id} className="hover:bg-emerald-50/35">
                          <td className="py-4 pr-6 tabular-nums text-[#6E6E73] whitespace-nowrap">
                            {formatDateId(row.tanggal)}
                          </td>
                          <td className="py-4 pr-6 font-medium text-[#1D1D1F]">
                            {row.nama_perlengkapan}
                          </td>
                          <td className="py-4 pr-8 text-right font-semibold tabular-nums text-[#1D1D1F] whitespace-nowrap">
                            {row.selisih > 0 ? '+' : ''}
                            {formatNumberId(row.selisih)} {row.satuan}
                          </td>
                          <td className="py-4 text-[#6E6E73]">{row.alasan}</td>
                          <td className="py-4 text-right">
                            <button
                              type="button"
                              onClick={() => void handleDeletePenyesuaian(row)}
                              aria-label={`Hapus penyesuaian stok #${row.id}`}
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-red-200 px-3 text-[14px] font-semibold text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              Hapus
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ))}
        </section>
      </div>

      {/* Modal Form */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModal(null);
          }}
        >
          <div className="w-full max-w-lg rounded-lg border border-zinc-200/80 bg-white p-6">
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-zinc-200/80 pb-4">
              <h2 className="text-[20px] font-semibold text-[#1D1D1F]">
                {modal.type === 'masuk' && 'Catat Barang Masuk'}
                {modal.type === 'penyesuaian' && 'Penyesuaian Stok (Opname)'}
                {modal.type === 'master' &&
                  (modal.editItem
                    ? `Ubah ${modal.editItem.nama_perlengkapan}`
                    : 'Tambah Master Perlengkapan')}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Tutup form"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#6E6E73] hover:bg-emerald-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-[#B91C1C] p-4 text-[14px] font-medium text-[#B91C1C]"
              >
                {formError}
              </div>
            )}

            {modal.type === 'masuk' && (
              <form onSubmit={handleMasukSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="masuk-kode"
                    className="mb-2 block text-[14px] font-semibold text-[#1D1D1F]"
                  >
                    Jenis perlengkapan
                  </label>
                  <select
                    id="masuk-kode"
                    value={masukKode}
                    onChange={(e) => setMasukKode(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 bg-white px-4 text-[16px] text-[#1D1D1F]"
                  >
                    {allItems.map((item) => (
                      <option
                        key={item.kode_perlengkapan}
                        value={item.kode_perlengkapan}
                      >
                        {item.nama_perlengkapan} ({item.satuan})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="masuk-tanggal"
                      className="mb-2 block text-[14px] font-semibold text-[#1D1D1F]"
                    >
                      Tanggal
                    </label>
                    <input
                      id="masuk-tanggal"
                      type="date"
                      required
                      value={masukTanggal}
                      onChange={(e) => setMasukTanggal(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 px-4 text-[16px] text-[#1D1D1F]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="masuk-jumlah"
                      className="mb-2 block text-[14px] font-semibold text-[#1D1D1F]"
                    >
                      Jumlah masuk
                    </label>
                    <input
                      id="masuk-jumlah"
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={masukJumlah}
                      onChange={(e) => setMasukJumlah(e.target.value)}
                      placeholder="Contoh: 50"
                      className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 px-4 text-[16px] text-[#1D1D1F]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="masuk-catatan"
                    className="mb-2 block text-[14px] font-semibold text-[#1D1D1F]"
                  >
                    Catatan (opsional)
                  </label>
                  <input
                    id="masuk-catatan"
                    type="text"
                    value={masukCatatan}
                    onChange={(e) => setMasukCatatan(e.target.value)}
                    placeholder="Contoh: Pembelian toko alat dapur"
                    className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 px-4 text-[16px] text-[#1D1D1F]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="min-h-[44px] rounded-lg border border-zinc-200/80 px-4 text-[16px] font-medium text-[#1D1D1F] hover:bg-emerald-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] rounded-lg bg-[#155E3E] px-6 text-[16px] font-semibold text-white hover:bg-[#104A31] disabled:opacity-60"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              </form>
            )}

            {modal.type === 'penyesuaian' && (
              <form onSubmit={handlePenyesuaianSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="opname-kode"
                    className="mb-2 block text-[14px] font-semibold text-[#1D1D1F]"
                  >
                    Jenis perlengkapan
                  </label>
                  <select
                    id="opname-kode"
                    value={opnameKode}
                    onChange={(e) => setOpnameKode(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 bg-white px-4 text-[16px] text-[#1D1D1F]"
                  >
                    {allItems.map((item) => (
                      <option
                        key={item.kode_perlengkapan}
                        value={item.kode_perlengkapan}
                      >
                        {item.nama_perlengkapan} (Sisa:{' '}
                        {formatNumberId(item.sisa)} {item.satuan})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="opname-tanggal"
                      className="mb-2 block text-[14px] font-semibold text-[#1D1D1F]"
                    >
                      Tanggal opname
                    </label>
                    <input
                      id="opname-tanggal"
                      type="date"
                      required
                      value={opnameTanggal}
                      onChange={(e) => setOpnameTanggal(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 px-4 text-[16px] text-[#1D1D1F]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="opname-selisih"
                      className="mb-2 block text-[14px] font-semibold text-[#1D1D1F]"
                    >
                      Selisih (+ tambah / - kurang)
                    </label>
                    <input
                      id="opname-selisih"
                      type="number"
                      step="0.01"
                      required
                      value={opnameSelisih}
                      onChange={(e) => setOpnameSelisih(e.target.value)}
                      placeholder="Contoh: -5 atau 10"
                      className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 px-4 text-[16px] text-[#1D1D1F]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="opname-alasan"
                    className="mb-2 block text-[14px] font-semibold text-[#1D1D1F]"
                  >
                    Alasan penyesuaian (wajib)
                  </label>
                  <input
                    id="opname-alasan"
                    type="text"
                    required
                    value={opnameAlasan}
                    onChange={(e) => setOpnameAlasan(e.target.value)}
                    placeholder="Contoh: Hasil hitung fisik gudang"
                    className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 px-4 text-[16px] text-[#1D1D1F]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="min-h-[44px] rounded-lg border border-zinc-200/80 px-4 text-[16px] font-medium text-[#1D1D1F] hover:bg-emerald-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] rounded-lg bg-[#155E3E] px-6 text-[16px] font-semibold text-white hover:bg-[#104A31] disabled:opacity-60"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan Opname'}
                  </button>
                </div>
              </form>
            )}

            {modal.type === 'master' && (
              <form onSubmit={handleMasterSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="master-kode"
                      className="mb-2 block text-[14px] font-semibold text-[#1D1D1F]"
                    >
                      Kode
                    </label>
                    <input
                      id="master-kode"
                      type="text"
                      required
                      disabled={Boolean(modal.editItem)}
                      value={masterKode}
                      onChange={(e) => setMasterKode(e.target.value)}
                      placeholder="Contoh: APR-01"
                      className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 px-4 text-[16px] text-[#1D1D1F] disabled:bg-[#F5F5F7]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="master-nama"
                      className="mb-2 block text-[14px] font-semibold text-[#1D1D1F]"
                    >
                      Nama perlengkapan
                    </label>
                    <input
                      id="master-nama"
                      type="text"
                      required
                      value={masterNama}
                      onChange={(e) => setMasterNama(e.target.value)}
                      placeholder="Contoh: Apron sekali pakai"
                      className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 px-4 text-[16px] text-[#1D1D1F]"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="master-kategori"
                      className="mb-2 block text-[14px] font-semibold text-[#1D1D1F]"
                    >
                      Kategori
                    </label>
                    <select
                      id="master-kategori"
                      value={masterKategori}
                      onChange={(e) => setMasterKategori(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 bg-white px-3 text-[16px] text-[#1D1D1F]"
                    >
                      <option value="APD/higiene">APD/higiene</option>
                      <option value="pendukung produksi">
                        Pendukung produksi
                      </option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="master-satuan"
                      className="mb-2 block text-[14px] font-semibold text-[#1D1D1F]"
                    >
                      Satuan
                    </label>
                    <input
                      id="master-satuan"
                      type="text"
                      required
                      value={masterSatuan}
                      onChange={(e) => setMasterSatuan(e.target.value)}
                      placeholder="pcs / meter"
                      className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 px-4 text-[16px] text-[#1D1D1F]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="master-min"
                      className="mb-2 block text-[14px] font-semibold text-[#1D1D1F]"
                    >
                      Stok minimum
                    </label>
                    <input
                      id="master-min"
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={masterMin}
                      onChange={(e) => setMasterMin(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-zinc-200/80 px-4 text-[16px] text-[#1D1D1F]"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="min-h-[44px] rounded-lg border border-zinc-200/80 px-4 text-[16px] font-medium text-[#1D1D1F] hover:bg-emerald-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] rounded-lg bg-[#155E3E] px-6 text-[16px] font-semibold text-white hover:bg-[#104A31] disabled:opacity-60"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
