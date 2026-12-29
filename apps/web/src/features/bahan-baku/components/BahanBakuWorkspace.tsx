'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useSessionQuery } from '@/features/auth';
import {
  ApiHttpError,
  createBahanMasukApi,
  createMasterBahanApi,
  createPenyesuaianBahanApi,
  deleteMasterBahanApi,
  fetchBahanBakuDetail,
  fetchBahanBakuLogs,
  fetchBahanBakuMonitoring,
  updateMasterBahanApi,
  type ApiBahanDetailResponse,
} from '../api';
import { formatDateId,
  canAdjustStock,
  canInputStokMasuk,
  canManageMasterBahan,
  formatNumberId,
  formatSignedNumberId,
  REFERENCE_DATE,
} from '../rules';
import type {
  BahanSummaryRow,
  LogAktivitas,
  MasterBahan,
  PenggunaDemo,
} from '../types';
import { BahanBakuTable } from './BahanBakuTable';
import { BuangKedaluwarsaModal } from './BuangKedaluwarsaModal';
import { DetailBahanModal } from './DetailBahanModal';
import { MasterBahanModal } from './MasterBahanModal';
import { PenyesuaianStokModal } from './PenyesuaianStokModal';
import { RiwayatAktivitasModal } from './RiwayatAktivitasModal';
import { StokMasukModal } from './StokMasukModal';

function keteranganLog(
  aksi: string,
  dataBaru: Record<string, unknown> | null,
  dataLama: Record<string, unknown> | null,
): string {
  const data = dataBaru ?? dataLama;
  if (!data) return '-';
  const kode =
    dataBaru?.kode_bahan ??
    dataBaru?.kode_item ??
    dataLama?.kode_bahan ??
    dataLama?.kode_item ??
    '';
  const nama = dataBaru?.nama_bahan ?? dataLama?.nama_bahan;
  if (aksi.startsWith('HAPUS_')) {
    const rincian = [
      nama,
      dataLama?.jumlah !== undefined &&
        `jumlah ${formatNumberId(Number(dataLama.jumlah))}`,
      dataLama?.selisih !== undefined &&
        `selisih ${formatSignedNumberId(Number(dataLama.selisih))}`,
      'dihapus',
    ].filter(Boolean);
    return `${kode ? `${kode}: ` : ''}${rincian.join(', ')}`;
  }
  const rincian = [
    nama,
    data.jumlah !== undefined && `jumlah ${formatNumberId(Number(data.jumlah))}`,
    data.selisih !== undefined && `selisih ${formatSignedNumberId(Number(data.selisih))}`,
    data.stok_minimum !== undefined &&
      `stok minimum ${formatNumberId(Number(data.stok_minimum))}`,
    data.sumber && `sumber ${data.sumber}`,
    data.alasan,
  ].filter(Boolean);
  return `${kode}: ${rincian.join(', ')}`;
}

type ActiveModal =
  | null
  | { type: 'stok-masuk'; kodeBahan?: string }
  | { type: 'penyesuaian'; kodeBahan?: string }
  | { type: 'buang-kedaluwarsa'; kodeBahan: string }
  | { type: 'detail'; kodeBahan: string }
  | { type: 'master' }
  | { type: 'riwayat' };

function getExpiredQty(row: BahanSummaryRow): number {
  if (row.stok_kedaluwarsa !== undefined) {
    return row.stok_kedaluwarsa;
  }
  return row.sisa > 0 && row.expiry_status === 'kedaluwarsa' ? row.sisa : 0;
}

export function BahanBakuWorkspace() {
  // Peran diambil dari akun yang sedang login
  const { data: sesi } = useSessionQuery();
  const currentUser = useMemo<PenggunaDemo>(
    () => ({
      id: sesi?.id ?? 0,
      nama: sesi?.nama ?? '',
      inisial: '',
      username: sesi?.username ?? '',
      peran: sesi?.peran ?? 'PEMBINA',
      labelPeran: '',
      deskripsiAkses: '',
    }),
    [sesi],
  );

  // State sinkronisasi API backend
  const [apiMode, setApiMode] = useState<'demo' | 'database' | null>(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [summaryRows, setSummaryRows] = useState<BahanSummaryRow[]>([]);
  const [logs, setLogs] = useState<LogAktivitas[]>([]);
  const [apiDetail, setApiDetail] = useState<ApiBahanDetailResponse | null>(
    null,
  );

  const [modal, setModal] = useState<ActiveModal>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const resolveUserName = useCallback(
    (id: number) => {
      if (sesi && sesi.id === id) return sesi.nama;
      return `Pengguna #${id}`;
    },
    [sesi],
  );

  const refreshFromApi = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    setLogsError(null);
    try {
      const [monResult, logsResult] = await Promise.allSettled([
        fetchBahanBakuMonitoring(),
        fetchBahanBakuLogs(),
      ]);

      if (monResult.status === 'rejected') {
        throw monResult.reason;
      }

      const mon = monResult.value;
      setApiMode(mon.mode);
      setSummaryRows(mon.items.map((item) => ({ ...item, fefo_lots: [] })));
      if (logsResult.status === 'fulfilled') {
        setLogs(
          logsResult.value.map((l) => ({
            id: l.id,
            waktu: l.waktu,
            pengguna: l.pengguna,
            nama_pengguna: l.nama_pengguna ?? resolveUserName(l.pengguna),
            peran_pengguna:
              l.peran_pengguna ??
              (sesi && sesi.id === l.pengguna ? sesi.peran : undefined),
            aksi: l.aksi,
            keterangan: keteranganLog(l.aksi, l.data_baru, l.data_lama),
            data_lama: l.data_lama,
            data_baru: l.data_baru,
          })),
        );
      } else {
        setLogs([]);
        setLogsError(
          logsResult.reason instanceof Error
            ? logsResult.reason.message
            : 'Riwayat aktivitas gagal dimuat.',
        );
      }
    } catch (err) {
      setApiMode(null);
      setApiError(
        err instanceof Error
          ? err.message
          : 'Tidak dapat mengambil data bahan baku dari server API.',
      );
      setSummaryRows([]);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [resolveUserName, sesi]);

  useEffect(() => {
    void refreshFromApi();
  }, [refreshFromApi]);

  // Master bahan selalu diturunkan dari data server
  const masterBahan = useMemo<MasterBahan[]>(
    () =>
      summaryRows.map(({ kode_bahan, nama_bahan, satuan, stok_minimum }) => ({
        kode_bahan,
        nama_bahan,
        satuan,
        stok_minimum,
      })),
    [summaryRows],
  );

  const allowAddStock = canInputStokMasuk(currentUser.peran);
  const allowAdjust = canAdjustStock(currentUser.peran);
  const allowManageMaster = canManageMasterBahan(currentUser.peran);
  const expiredRows = useMemo(
    () => summaryRows.filter((r) => getExpiredQty(r) > 0),
    [summaryRows],
  );
  const buangMaterial =
    modal?.type === 'buang-kedaluwarsa'
      ? summaryRows.find((r) => r.kode_bahan === modal.kodeBahan) ?? null
      : null;

  useEffect(() => {
    if (modal?.type !== 'detail' || !apiMode) {
      setApiDetail(null);
      setDetailError(null);
      return;
    }
    let cancelled = false;
    setDetailError(null);
    fetchBahanBakuDetail(modal.kodeBahan)
      .then((detail) => {
        if (!cancelled) setApiDetail(detail);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setApiDetail(null);
          setDetailError(
            err instanceof Error
              ? err.message
              : 'Detail bahan baku gagal dimuat dari server.',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [modal, apiMode]);

  const detailMaterial: BahanSummaryRow | null =
    modal?.type === 'detail'
      ? apiDetail && apiDetail.summary.kode_bahan === modal.kodeBahan
        ? { ...apiDetail.summary, fefo_lots: apiDetail.fefo_lots }
        : summaryRows.find((r) => r.kode_bahan === modal.kodeBahan) ?? null
      : null;

  const activeDetail =
    modal?.type === 'detail' &&
    apiDetail?.summary.kode_bahan === modal.kodeBahan
      ? apiDetail
      : null;

  const detailPemakaian = activeDetail?.riwayat_pemakaian ?? [];

  const detailPenyesuaian = (activeDetail?.riwayat_penyesuaian ?? []).map(
    (s) => ({
      ...s,
      nama_pencatat: s.nama_pencatat ?? resolveUserName(s.dicatat_oleh),
    }),
  );

  const handleSaveStokMasuk = async (payload: {
    tanggal: string;
    kode_bahan: string;
    jumlah: number;
    sumber: string;
    no_lot?: string;
    tgl_kedaluwarsa?: string;
    tgl_sangrai?: string;
    catatan?: string;
  }): Promise<string | null> => {
    const itemMaster = masterBahan.find(
      (m) => m.kode_bahan === payload.kode_bahan,
    );

    try {
      await createBahanMasukApi(payload);
      await refreshFromApi();
      setModal(null);
      setFeedback(
        `Stok masuk ${itemMaster?.nama_bahan ?? payload.kode_bahan} (+${formatNumberId(payload.jumlah)} ${itemMaster?.satuan ?? 'kg'}) berhasil disimpan.`,
      );
      return null;
    } catch (err) {
      if (err instanceof ApiHttpError) return err.message;
      return 'Gagal terhubung ke server API.';
    }
  };

  const handleSavePenyesuaian = async (payload: {
    tanggal: string;
    kode_bahan: string;
    selisih: number;
    alasan: string;
  }): Promise<string | null> => {
    const itemSummary = summaryRows.find(
      (r) => r.kode_bahan === payload.kode_bahan,
    );

    try {
      await createPenyesuaianBahanApi(payload);
      await refreshFromApi();
      setModal(null);
      setFeedback(
        `Penyesuaian stok ${itemSummary?.nama_bahan ?? payload.kode_bahan} (${formatSignedNumberId(payload.selisih, itemSummary?.satuan)}) berhasil disimpan.`,
      );
      return null;
    } catch (err) {
      if (err instanceof ApiHttpError) return err.message;
      return 'Gagal terhubung ke server API.';
    }
  };

  const handleSaveBuangKedaluwarsa = async (payload: {
    tanggal: string;
    kode_bahan: string;
    selisih: number;
    alasan: string;
  }): Promise<string | null> => {
    const itemSummary = summaryRows.find(
      (r) => r.kode_bahan === payload.kode_bahan,
    );

    try {
      await createPenyesuaianBahanApi(payload);
      await refreshFromApi();
      setModal(null);
      setFeedback(
        `Stok kedaluwarsa ${itemSummary?.nama_bahan ?? payload.kode_bahan} (${formatNumberId(Math.abs(payload.selisih))} ${itemSummary?.satuan ?? ''}) berhasil dipisahkan/dibuang dan tercatat di Laporan.`,
      );
      return null;
    } catch (err) {
      if (err instanceof ApiHttpError) return err.message;
      return 'Gagal terhubung ke server API.';
    }
  };

  const handleSaveMasterBahan = async (
    item: MasterBahan,
    isEdit: boolean,
  ): Promise<string | null> => {
    try {
      if (isEdit) {
        await updateMasterBahanApi(item.kode_bahan, {
          nama_bahan: item.nama_bahan,
          satuan: item.satuan,
          stok_minimum: item.stok_minimum,
        });
        setFeedback(`Master bahan ${item.nama_bahan} berhasil diperbarui.`);
      } else {
        await createMasterBahanApi(item);
        setFeedback(`Master bahan ${item.nama_bahan} berhasil ditambahkan.`);
      }
      await refreshFromApi();
      return null;
    } catch (err) {
      if (err instanceof ApiHttpError) return err.message;
      return 'Gagal terhubung ke server API.';
    }
  };

  const handleTambahBahan = async (
    item: MasterBahan,
    jumlahAwal: number,
    kedaluwarsa: string,
  ): Promise<string | null> => {
    // Server bisa mengganti kode kalau nomornya pernah dipakai bahan yang sudah dihapus
    let kodeTersimpan = item.kode_bahan;
    try {
      kodeTersimpan = (await createMasterBahanApi(item)).kode_bahan;
    } catch (err) {
      return err instanceof ApiHttpError ? err.message : 'Gagal terhubung ke server API.';
    }

    let pesan = `${item.nama_bahan} sudah ditambahkan.`;
    if (jumlahAwal > 0) {
      try {
        await createBahanMasukApi({
          tanggal: REFERENCE_DATE,
          kode_bahan: kodeTersimpan,
          jumlah: jumlahAwal,
          sumber: 'Stok awal',
          tgl_kedaluwarsa: kedaluwarsa || undefined,
        });
      } catch {
        pesan = `${item.nama_bahan} sudah ditambahkan, tapi stok awal gagal. Catat lewat + Stok Masuk.`;
      }
    }
    await refreshFromApi();
    setModal(null);
    setFeedback(pesan);
    return null;
  };

  const handleDeleteMasterBahan = async (
    kodeBahan: string,
  ): Promise<string | null> => {
    try {
      await deleteMasterBahanApi(kodeBahan);
      await refreshFromApi();
      setModal(null);
      setFeedback(`Master bahan ${kodeBahan} berhasil dihapus.`);
      return null;
    } catch (err) {
      if (err instanceof ApiHttpError) return err.message;
      return 'Gagal terhubung ke server API.';
    }
  };

  const tombolPutih =
    'min-h-[44px] inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50 sm:text-base';
  const tombolHijau =
    'min-h-[44px] inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-[#155E3E] px-5 text-sm font-semibold text-white transition hover:bg-[#104A31] sm:text-base';

  return (
    <AppShell modeBadge={apiMode ?? undefined}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            Bahan Baku
          </h1>
          <div
            className={
              allowManageMaster
                ? 'grid grid-cols-2 gap-2 sm:flex sm:items-center'
                : 'flex items-center'
            }
          >
            <button
              type="button"
              onClick={() => setModal({ type: 'riwayat' })}
              className={`${tombolPutih} w-full sm:w-auto`}
            >
              Riwayat
            </button>
            {allowManageMaster && (
              <button
                type="button"
                onClick={() => setModal({ type: 'master' })}
                className={`${tombolHijau} w-full sm:w-auto`}
              >
                + Bahan Baru
              </button>
            )}
          </div>
        </div>

        {apiError && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-base text-rose-900"
          >
            <p className="font-semibold">Gagal memuat data bahan baku</p>
            <p className="mt-1 text-sm">{apiError}</p>
            <button
              type="button"
              onClick={() => void refreshFromApi()}
              className="mt-3 inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-rose-300 bg-white px-5 text-sm font-semibold text-rose-800 transition hover:bg-rose-100"
            >
              Coba lagi
            </button>
          </div>
        )}

        {logsError && !apiError && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900"
          >
            Riwayat aktivitas gagal dimuat: {logsError}
          </div>
        )}

        {detailError && !apiError && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-900"
          >
            {detailError}
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-sm font-medium text-emerald-900 sm:text-base"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#155E3E]" aria-hidden="true" />
              <span>{feedback}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Tutup notifikasi sukses"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-emerald-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {!loading && expiredRows.length > 0 && (
          <section
            role="alert"
            className="rounded-3xl border border-rose-200 bg-rose-50 p-5 text-rose-950"
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold text-rose-900 sm:text-lg">
                  Peringatan: Bahan Baku Kedaluwarsa Ditemukan
                </h2>
                <p className="mt-1 text-sm text-rose-800">
                  Segera pisahkan dari stok yang masih bagus agar tidak tercampur.
                  Bahan yang sudah kedaluwarsa otomatis diblokir saat membuat batch
                  produksi baru.
                </p>
                {!allowAdjust && (
                  <p className="mt-1 text-xs font-medium text-rose-700">
                    Hubungi Admin atau Pengurus untuk memisahkan dan memusnahkan
                    stok kedaluwarsa ini.
                  </p>
                )}
              </div>
            </div>

            <ul className="mt-4 divide-y divide-rose-200/80 rounded-2xl border border-rose-200/80 bg-white">
              {expiredRows.map((row) => (
                <li
                  key={row.kode_bahan}
                  className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-900 sm:text-base">
                      {row.nama_bahan}{' '}
                      <span className="font-normal text-zinc-500">
                        ({row.kode_bahan})
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-600 sm:text-sm">
                      Kedaluwarsa:{' '}
                      <strong className="font-semibold text-rose-700">
                        {formatNumberId(getExpiredQty(row))} {row.satuan}
                      </strong>{' '}
                      · Layak pakai:{' '}
                      <strong className="font-semibold text-[#155E3E]">
                        {formatNumberId(
                          row.stok_layak_pakai ??
                            Math.max(0, row.sisa - getExpiredQty(row)),
                        )}{' '}
                        {row.satuan}
                      </strong>
                      {row.expired_expiries && row.expired_expiries.length > 0
                        ? ` · Tanggal kedaluwarsa ${row.expired_expiries.map((d) => formatDateId(d)).join(', ')}`
                        : row.nearest_expiry
                          ? ` · Tanggal kedaluwarsa ${formatDateId(row.nearest_expiry)}`
                          : ''}
                    </p>
                  </div>
                  {allowAdjust ? (
                    <button
                      type="button"
                      onClick={() =>
                        setModal({
                          type: 'buang-kedaluwarsa',
                          kodeBahan: row.kode_bahan,
                        })
                      }
                      className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-rose-700 px-4 text-sm font-semibold text-white transition hover:bg-rose-800"
                    >
                      Pisahkan / Buang
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setModal({ type: 'detail', kodeBahan: row.kode_bahan })
                      }
                      className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-800 transition hover:bg-rose-100"
                    >
                      Lihat Detail
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {loading && summaryRows.length === 0 ? (
          <div className="rounded-3xl border border-zinc-200/80 bg-white px-6 py-12 text-center text-base text-zinc-500">
            Memuat data bahan baku...
          </div>
        ) : !apiError || summaryRows.length > 0 ? (
          <BahanBakuTable
            rows={summaryRows}
            canAddStock={allowAddStock}
            canAdjust={allowAdjust}
            onOpenStokMasuk={(kodeBahan) =>
              setModal({ type: 'stok-masuk', kodeBahan })
            }
            onOpenHitungUlang={(kodeBahan) =>
              setModal({ type: 'penyesuaian', kodeBahan })
            }
            onOpenBuangKedaluwarsa={(kodeBahan) =>
              setModal({ type: 'buang-kedaluwarsa', kodeBahan })
            }
            onOpenDetail={(kodeBahan) =>
              setModal({ type: 'detail', kodeBahan })
            }
          />
        ) : null}
      </div>

      {/* Modal Kode 2: Catat Stok Masuk */}
      <StokMasukModal
        open={modal?.type === 'stok-masuk'}
        initialKodeBahan={
          modal?.type === 'stok-masuk' ? modal.kodeBahan : undefined
        }
        masterBahan={masterBahan}
        onClose={() => setModal(null)}
        onSubmit={handleSaveStokMasuk}
      />


      {/* Modal Kode 3: Penyesuaian / Hitung Ulang Stok */}
      <PenyesuaianStokModal
        open={modal?.type === 'penyesuaian'}
        initialKodeBahan={
          modal?.type === 'penyesuaian' ? modal.kodeBahan : undefined
        }
        rows={summaryRows}
        canAdjust={allowAdjust}
        onClose={() => setModal(null)}
        onSubmit={handleSavePenyesuaian}
      />

      {/* Modal Pisahkan & Buang Bahan Kedaluwarsa */}
      <BuangKedaluwarsaModal
        open={modal?.type === 'buang-kedaluwarsa'}
        material={buangMaterial}
        canAdjust={allowAdjust}
        onClose={() => setModal(null)}
        onSubmit={handleSaveBuangKedaluwarsa}
      />

      {/* Modal Kode 4: Riwayat Bahan */}
      <DetailBahanModal
        open={modal?.type === 'detail'}
        material={detailMaterial}
        loading={!activeDetail && !detailError}
        loadError={detailError}
        masukList={activeDetail?.riwayat_masuk ?? []}
        pemakaianList={detailPemakaian}
        penyesuaianList={detailPenyesuaian}
        canManage={allowManageMaster}
        canAdjust={allowAdjust}
        onOpenBuangKedaluwarsa={(kodeBahan) =>
          setModal({ type: 'buang-kedaluwarsa', kodeBahan })
        }
        onClose={() => setModal(null)}
        onSaveMaster={handleSaveMasterBahan}
        onDeleteMaster={handleDeleteMasterBahan}
      />

      {/* Modal Pendukung: Tambah Bahan Baru */}
      <MasterBahanModal
        open={modal?.type === 'master'}
        masterBahan={masterBahan}
        onClose={() => setModal(null)}
        onSaveBaru={handleTambahBahan}
      />

      {/* Modal Pendukung: Riwayat Aktivitas (E-04) */}
      <RiwayatAktivitasModal
        open={modal?.type === 'riwayat'}
        logs={logs}
        loadError={logsError ?? apiError}
        onClose={() => setModal(null)}
      />
    </AppShell>
  );
}