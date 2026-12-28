'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useSessionQuery } from '@/features/auth';
import {
  ApiHttpError,
  createBahanMasukApi,
  createMasterBahanApi,
  createPenyesuaianBahanApi,
  deleteBahanMasukApi,
  deleteMasterBahanApi,
  deletePenyesuaianBahanApi,
  fetchBahanBakuDetail,
  fetchBahanBakuLogs,
  fetchBahanBakuMonitoring,
  updateMasterBahanApi,
  type ApiBahanDetailResponse,
} from '../api';
import {
  canAdjustStock,
  canInputStokMasuk,
  canManageMasterBahan,
  formatNumberId,
  formatSignedNumberId,
  REFERENCE_DATE,
} from '../rules';
import { DEMO_USERS } from '../seed-data';
import type {
  BahanNotification,
  BahanSummaryRow,
  LogAktivitas,
  MasterBahan,
  PenggunaDemo,
} from '../types';
import { BahanBakuTable } from './BahanBakuTable';
import { DetailBahanModal } from './DetailBahanModal';
import { MasterBahanModal } from './MasterBahanModal';
import { PenyesuaianStokModal } from './PenyesuaianStokModal';
import { RiwayatAktivitasModal } from './RiwayatAktivitasModal';
import { StokMasukModal } from './StokMasukModal';

function namaPengguna(id: number): string {
  return DEMO_USERS.find((u) => u.id === id)?.nama ?? `Pengguna #${id}`;
}

function keteranganLog(data: Record<string, unknown> | null): string {
  if (!data) return '-';
  const kode = data.kode_bahan ?? data.kode_item ?? '';
  const rincian = [
    data.nama_bahan,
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
  | { type: 'detail'; kodeBahan: string }
  | { type: 'master' }
  | { type: 'riwayat' };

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
  const [apiError, setApiError] = useState<string | null>(null);
  const [summaryRows, setSummaryRows] = useState<BahanSummaryRow[]>([]);
  const [notifications, setNotifications] = useState<BahanNotification[]>([]);
  const [logs, setLogs] = useState<LogAktivitas[]>([]);
  const [apiDetail, setApiDetail] = useState<ApiBahanDetailResponse | null>(
    null,
  );

  const [modal, setModal] = useState<ActiveModal>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const refreshFromApi = useCallback(async () => {
    try {
      const [mon, apiLogs] = await Promise.all([
        fetchBahanBakuMonitoring(),
        fetchBahanBakuLogs().catch(() => []),
      ]);
      setApiMode(mon.mode);
      setApiError(null);
      setSummaryRows(mon.items.map((item) => ({ ...item, fefo_lots: [] })));
      setNotifications(mon.notifications);
      setLogs(
        apiLogs.map((l) => ({
          id: l.id,
          waktu: l.waktu,
          pengguna: l.pengguna,
          nama_pengguna: namaPengguna(l.pengguna),
          peran_pengguna:
            DEMO_USERS.find((u) => u.id === l.pengguna)?.peran ?? 'OPERATOR',
          aksi: l.aksi,
          keterangan: keteranganLog(l.data_baru),
          data_lama: l.data_lama,
          data_baru: l.data_baru,
        })),
      );
    } catch {
      setApiMode(null);
      setApiError('Tidak bisa mengambil data dari server API.');
      setSummaryRows([]);
      setNotifications([]);
      setLogs([]);
    }
  }, []);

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

  useEffect(() => {
    if (modal?.type !== 'detail' || !apiMode) {
      setApiDetail(null);
      return;
    }
    let cancelled = false;
    fetchBahanBakuDetail(modal.kodeBahan)
      .then((detail) => {
        if (!cancelled) setApiDetail(detail);
      })
      .catch(() => {
        if (!cancelled) setApiDetail(null);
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
    (s) => ({ ...s, nama_pencatat: namaPengguna(s.dicatat_oleh) }),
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
      await createBahanMasukApi(payload, currentUser);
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
      await createPenyesuaianBahanApi(payload, currentUser);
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

  const handleSaveMasterBahan = async (
    item: MasterBahan,
    isEdit: boolean,
  ): Promise<string | null> => {
    try {
      if (isEdit) {
        await updateMasterBahanApi(
          item.kode_bahan,
          {
            nama_bahan: item.nama_bahan,
            satuan: item.satuan,
            stok_minimum: item.stok_minimum,
          },
          currentUser,
        );
        setFeedback(`Master bahan ${item.nama_bahan} berhasil diperbarui.`);
      } else {
        await createMasterBahanApi(item, currentUser);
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
      kodeTersimpan = (await createMasterBahanApi(item, currentUser)).kode_bahan;
    } catch (err) {
      return err instanceof ApiHttpError ? err.message : 'Gagal terhubung ke server API.';
    }

    let pesan = `${item.nama_bahan} sudah ditambahkan.`;
    if (jumlahAwal > 0) {
      try {
        await createBahanMasukApi(
          {
            tanggal: REFERENCE_DATE,
            kode_bahan: kodeTersimpan,
            jumlah: jumlahAwal,
            sumber: 'Stok awal',
            tgl_kedaluwarsa: kedaluwarsa || undefined,
          },
          currentUser,
        );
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
      await deleteMasterBahanApi(kodeBahan, currentUser);
      await refreshFromApi();
      setModal(null);
      setFeedback(`Master bahan ${kodeBahan} berhasil dihapus.`);
      return null;
    } catch (err) {
      if (err instanceof ApiHttpError) return err.message;
      return 'Gagal terhubung ke server API.';
    }
  };

  const handleDeleteBahanMasuk = async (
    id: number,
  ): Promise<string | null> => {
    try {
      await deleteBahanMasukApi(id, currentUser);
      await refreshFromApi();
      setModal(null);
      setFeedback(`Catatan bahan masuk #${id} berhasil dihapus.`);
      return null;
    } catch (err) {
      if (err instanceof ApiHttpError) return err.message;
      return 'Gagal terhubung ke server API.';
    }
  };

  const handleDeletePenyesuaianBahan = async (
    id: number,
  ): Promise<string | null> => {
    try {
      await deletePenyesuaianBahanApi(id, currentUser);
      await refreshFromApi();
      setModal(null);
      setFeedback(`Penyesuaian stok #${id} berhasil dihapus.`);
      return null;
    } catch (err) {
      if (err instanceof ApiHttpError) return err.message;
      return 'Gagal terhubung ke server API.';
    }
  };

  const tombolPutih =
    'min-h-[44px] inline-flex items-center justify-center whitespace-nowrap px-4 py-2 rounded-xl text-base font-semibold shadow-sm transition-colors bg-white border border-[#E1E8E4] text-[#172B27] hover:bg-[#F5F7F5]';
  const tombolHijau =
    'min-h-[44px] inline-flex items-center justify-center whitespace-nowrap px-4 py-2 rounded-xl text-base font-semibold shadow-sm transition-colors bg-[#075B46] text-white hover:bg-[#07966D]';

  return (
    <AppShell modeBadge={apiMode ?? undefined}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-3xl font-bold tracking-tight text-[#172B27]">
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
            className="rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6] px-4 py-3 text-base text-[#93000A]"
          >
            {apiError}
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-[#075B46]/25 bg-[#E8F5F0] px-4 py-3 text-base text-[#075B46]"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="font-medium">{feedback}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Tutup notifikasi sukses"
              className="rounded-md p-1 hover:bg-[#075B46]/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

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
          onOpenDetail={(kodeBahan) =>
            setModal({ type: 'detail', kodeBahan })
          }
        />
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

      {/* Modal Kode 4: Riwayat Bahan */}
      <DetailBahanModal
        open={modal?.type === 'detail'}
        material={detailMaterial}
        masukList={activeDetail?.riwayat_masuk ?? []}
        pemakaianList={detailPemakaian}
        penyesuaianList={detailPenyesuaian}
        canManage={allowManageMaster}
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
        onClose={() => setModal(null)}
      />
    </AppShell>
  );
}