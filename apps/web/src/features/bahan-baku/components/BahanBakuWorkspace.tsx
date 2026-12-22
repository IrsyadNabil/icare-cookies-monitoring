'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Plus, X } from 'lucide-react';
import {
  ApiHttpError,
  createBahanMasukApi,
  createMasterBahanApi,
  createPenyesuaianBahanApi,
  fetchBahanBakuDetail,
  fetchBahanBakuLogs,
  fetchBahanBakuMonitoring,
  updateMasterBahanApi,
  type ApiBahanDetailResponse,
} from '../api';
import {
  buildBahanNotifications,
  buildBahanSummaryRows,
  canAdjustStock,
  canInputStokMasuk,
  canManageMasterBahan,
  formatNumberId,
  formatSignedNumberId,
  REFERENCE_DATE,
} from '../rules';
import {
  DEMO_USERS,
  INITIAL_BAHAN_MASUK,
  INITIAL_LOG_AKTIVITAS,
  INITIAL_MASTER_BAHAN,
  INITIAL_PEMAKAIAN_BAHAN,
  INITIAL_PENYESUAIAN_STOK,
} from '../seed-data';
import type {
  BahanMasuk,
  BahanNotification,
  BahanSummaryRow,
  LogAktivitas,
  MasterBahan,
  PemakaianBahanBatch,
  PenggunaDemo,
  PenyesuaianStok,
} from '../types';
import { BahanBakuTable } from './BahanBakuTable';
import { DetailBahanModal } from './DetailBahanModal';
import { HelpModal } from './HelpModal';
import { LoginRoleModal } from './LoginRoleModal';
import { MasterBahanModal } from './MasterBahanModal';
import { PenyesuaianStokModal } from './PenyesuaianStokModal';
import { RiwayatAktivitasModal } from './RiwayatAktivitasModal';
import { SidebarNav } from './SidebarNav';
import { StokMasukModal } from './StokMasukModal';
import { TambahBahanModal } from './TambahBahanModal';
import { TopHeader } from './TopHeader';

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
  | { type: 'tambah-bahan' }
  | { type: 'penyesuaian'; kodeBahan?: string }
  | { type: 'detail'; kodeBahan: string }
  | { type: 'login' }
  | { type: 'master' }
  | { type: 'riwayat' }
  | { type: 'help' };

export function BahanBakuWorkspace() {
  const [currentUser, setCurrentUser] = useState<PenggunaDemo>(DEMO_USERS[0]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dateLabel, setDateLabel] = useState('');

  // Diisi di browser agar tidak beku di tanggal saat build
  useEffect(() => {
    setDateLabel(
      new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
      }).format(new Date()),
    );
  }, []);

  // State lokal fallback saat server API belum berjalan
  const [masterBahan, setMasterBahan] =
    useState<MasterBahan[]>(INITIAL_MASTER_BAHAN);
  const [bahanMasuk, setBahanMasuk] =
    useState<BahanMasuk[]>(INITIAL_BAHAN_MASUK);
  const [pemakaian] = useState<PemakaianBahanBatch[]>(INITIAL_PEMAKAIAN_BAHAN);
  const [penyesuaian, setPenyesuaian] = useState<PenyesuaianStok[]>(
    INITIAL_PENYESUAIAN_STOK,
  );
  const [logs, setLogs] = useState<LogAktivitas[]>(INITIAL_LOG_AKTIVITAS);

  // State sinkronisasi API backend
  const [apiMode, setApiMode] = useState<'demo' | 'database' | null>(null);
  const [apiRows, setApiRows] = useState<BahanSummaryRow[] | null>(null);
  const [apiNotifications, setApiNotifications] = useState<
    BahanNotification[] | null
  >(null);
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
      setMasterBahan(
        mon.items.map((item) => ({
          kode_bahan: item.kode_bahan,
          nama_bahan: item.nama_bahan,
          satuan: item.satuan,
          stok_minimum: item.stok_minimum,
        })),
      );
      setApiRows(
        mon.items.map((item) => ({
          ...item,
          fefo_lots: [],
        })),
      );
      setApiNotifications(mon.notifications);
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
      // Tetap gunakan data contoh in-memory lokal bila backend belum aktif
      setApiMode(null);
      setApiRows(null);
      setApiNotifications(null);
    }
  }, []);

  useEffect(() => {
    void refreshFromApi();
  }, [refreshFromApi]);

  const localSummaryRows = useMemo(
    () =>
      buildBahanSummaryRows({
        masterBahan,
        bahanMasuk,
        pemakaian,
        penyesuaian,
        referenceDate: REFERENCE_DATE,
      }),
    [masterBahan, bahanMasuk, pemakaian, penyesuaian],
  );

  const summaryRows = apiRows ?? localSummaryRows;

  const notifications = useMemo(
    () => apiNotifications ?? buildBahanNotifications(summaryRows),
    [apiNotifications, summaryRows],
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

  // Saat terhubung ke API, jangan pakai data contoh selagi detail dimuat
  const detailPemakaian = apiMode
    ? (activeDetail?.riwayat_pemakaian ?? [])
    : pemakaian;

  const detailPenyesuaian = apiMode
    ? (activeDetail?.riwayat_penyesuaian ?? []).map((s) => ({
        ...s,
        nama_pencatat: namaPengguna(s.dicatat_oleh),
      }))
    : penyesuaian;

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

    if (apiMode) {
      try {
        await createBahanMasukApi(payload, currentUser);
        await refreshFromApi();
        setModal(null);
        setFeedback(
          `Stok masuk ${itemMaster?.nama_bahan ?? payload.kode_bahan} (+${formatNumberId(payload.jumlah)} ${itemMaster?.satuan ?? 'kg'}) berhasil disimpan.`,
        );
        return null;
      } catch (err) {
        if (err instanceof ApiHttpError) {
          return err.message;
        }
        return 'Gagal terhubung ke server API.';
      }
    }

    const nextId =
      bahanMasuk.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    const newEntry: BahanMasuk = {
      id: nextId,
      tanggal: payload.tanggal,
      kode_bahan: payload.kode_bahan,
      jumlah: payload.jumlah,
      sumber: payload.sumber,
      no_lot: payload.no_lot ?? null,
      tgl_sangrai: payload.tgl_sangrai ?? null,
      tgl_kedaluwarsa: payload.tgl_kedaluwarsa ?? null,
      catatan: payload.catatan ?? null,
      dicatat_oleh: currentUser.id,
      nama_pencatat: currentUser.nama,
    };

    setBahanMasuk((prev) => [...prev, newEntry]);
    setLogs((prev) => [
      {
        id: prev.reduce((max, l) => Math.max(max, l.id), 0) + 1,
        waktu: new Date().toISOString(),
        pengguna: currentUser.id,
        nama_pengguna: currentUser.nama,
        peran_pengguna: currentUser.peran,
        aksi: 'CATAT_BAHAN_MASUK',
        keterangan: `Mencatat ${formatNumberId(payload.jumlah)} ${itemMaster?.satuan ?? 'kg'} ${itemMaster?.nama_bahan ?? payload.kode_bahan} (${payload.kode_bahan}) dari ${payload.sumber}`,
        data_baru: { ...newEntry },
      },
      ...prev,
    ]);

    setModal(null);
    setFeedback(
      `Stok masuk ${itemMaster?.nama_bahan ?? payload.kode_bahan} (+${formatNumberId(payload.jumlah)} ${itemMaster?.satuan ?? 'kg'}) berhasil dicatat.`,
    );
    return null;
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

    if (apiMode) {
      try {
        await createPenyesuaianBahanApi(payload, currentUser);
        await refreshFromApi();
        setModal(null);
        setFeedback(
          `Penyesuaian stok ${itemSummary?.nama_bahan ?? payload.kode_bahan} (${formatSignedNumberId(payload.selisih, itemSummary?.satuan)}) berhasil disimpan.`,
        );
        return null;
      } catch (err) {
        if (err instanceof ApiHttpError) {
          return err.message;
        }
        return 'Gagal terhubung ke server API.';
      }
    }

    const nextId =
      penyesuaian.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    const newAdjustment: PenyesuaianStok = {
      id: nextId,
      tanggal: payload.tanggal,
      jenis_item: 'bahan',
      kode_item: payload.kode_bahan,
      selisih: payload.selisih,
      alasan: payload.alasan,
      dicatat_oleh: currentUser.id,
      nama_pencatat: currentUser.nama,
    };

    setPenyesuaian((prev) => [...prev, newAdjustment]);
    setLogs((prev) => [
      {
        id: prev.reduce((max, l) => Math.max(max, l.id), 0) + 1,
        waktu: new Date().toISOString(),
        pengguna: currentUser.id,
        nama_pengguna: currentUser.nama,
        peran_pengguna: currentUser.peran,
        aksi: 'PENYESUAIAN_STOK',
        keterangan: `Penyesuaian ${itemSummary?.nama_bahan ?? payload.kode_bahan} (${payload.kode_bahan}): ${formatSignedNumberId(payload.selisih, itemSummary?.satuan)} — ${payload.alasan}`,
        data_lama: itemSummary ? { sisa: itemSummary.sisa } : null,
        data_baru: { ...newAdjustment },
      },
      ...prev,
    ]);

    setModal(null);
    setFeedback(
      `Penyesuaian stok ${itemSummary?.nama_bahan ?? payload.kode_bahan} (${formatSignedNumberId(payload.selisih, itemSummary?.satuan)}) berhasil disimpan.`,
    );
    return null;
  };

  const handleSaveMasterBahan = async (
    item: MasterBahan,
    isEdit: boolean,
  ): Promise<string | null> => {
    if (apiMode) {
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
        if (err instanceof ApiHttpError) {
          return err.message;
        }
        return 'Gagal terhubung ke server API.';
      }
    }

    if (isEdit) {
      const existing = masterBahan.find(
        (m) => m.kode_bahan === item.kode_bahan,
      );
      setMasterBahan((prev) =>
        prev.map((m) => (m.kode_bahan === item.kode_bahan ? item : m)),
      );
      setLogs((prev) => [
        {
          id: prev.reduce((max, l) => Math.max(max, l.id), 0) + 1,
          waktu: new Date().toISOString(),
          pengguna: currentUser.id,
          nama_pengguna: currentUser.nama,
          peran_pengguna: currentUser.peran,
          aksi: 'UBAH_MASTER_BAHAN',
          keterangan: `Memperbarui master ${item.nama_bahan} (${item.kode_bahan}), stok minimum ${formatNumberId(item.stok_minimum)} ${item.satuan}`,
          data_lama: existing ? { ...existing } : null,
          data_baru: { ...item },
        },
        ...prev,
      ]);
      setFeedback(`Master bahan ${item.nama_bahan} berhasil diperbarui.`);
      return null;
    }

    const duplicate = masterBahan.some(
      (m) => m.kode_bahan.toLowerCase() === item.kode_bahan.toLowerCase(),
    );
    if (duplicate) {
      return `Kode bahan ${item.kode_bahan} sudah terdaftar.`;
    }

    setMasterBahan((prev) => [...prev, item]);
    setLogs((prev) => [
      {
        id: prev.reduce((max, l) => Math.max(max, l.id), 0) + 1,
        waktu: new Date().toISOString(),
        pengguna: currentUser.id,
        nama_pengguna: currentUser.nama,
        peran_pengguna: currentUser.peran,
        aksi: 'TAMBAH_MASTER_BAHAN',
        keterangan: `Menambahkan master bahan ${item.nama_bahan} (${item.kode_bahan})`,
        data_baru: { ...item },
      },
      ...prev,
    ]);
    setFeedback(`Master bahan ${item.nama_bahan} berhasil ditambahkan.`);
    return null;
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F9F8] text-[#191C1A] lg:flex-row">
      {/* Sidebar Navigasi */}
      <SidebarNav
        currentUser={currentUser}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenRiwayat={() => setModal({ type: 'riwayat' })}
        onOpenMaster={() => setModal({ type: 'master' })}
      />

      {/* Area Kerja Utama */}
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div>
          <TopHeader
            dateLabel={dateLabel}
            notifications={notifications}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onOpenLoginModal={() => setModal({ type: 'login' })}
            onSelectNotificationMaterial={(kodeBahan) =>
              setModal({ type: 'detail', kodeBahan })
            }
          />

          <main className="flex flex-col gap-6 px-4 py-7 sm:px-6 lg:px-8">
            {/* Judul Halaman & Tombol Aksi */}
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-[12px] font-semibold uppercase tracking-[0.6px] text-[#164A35]">
                  MONITORING PRODUKSI
                </span>
                <h1 className="jj-headline text-[26px] font-bold leading-[34px] tracking-[-0.25px] text-[#191C1A] sm:text-[32px] sm:leading-[40px] sm:tracking-[-0.5px]">
                  Bahan Baku
                </h1>
                <p className="text-[14px] leading-[20px] text-[#4F5B54]">
                  Pantau penerimaan, penggunaan, dan persediaan material.
                </p>
              </div>

              {(allowAdjust || allowAddStock || currentUser.peran === 'ADMIN') && (
                <div className="flex flex-wrap items-center gap-3">
                  {allowAdjust && (
                    <button
                      type="button"
                      onClick={() => setModal({ type: 'penyesuaian' })}
                      title="Penyesuaian / hitung ulang stok"
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#191C1A] transition-colors hover:bg-[#F3F4F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35] focus-visible:ring-offset-2"
                    >
                      Hitung Ulang
                    </button>
                  )}

                  {currentUser.peran === 'ADMIN' ? (
                    <button
                      type="button"
                      onClick={() => setModal({ type: 'tambah-bahan' })}
                      title="Tambah jenis bahan baku baru (Master Bahan)"
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] bg-[#164A35] px-4 py-2.5 text-[14px] font-semibold text-white transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35] focus-visible:ring-offset-2"
                    >
                      <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
                      <span>Tambah Bahan Baku</span>
                    </button>
                  ) : (
                    allowAddStock && (
                      <button
                        type="button"
                        onClick={() => setModal({ type: 'stok-masuk' })}
                        title="Catat penerimaan stok bahan baku"
                        className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] bg-[#164A35] px-4 py-2.5 text-[14px] font-semibold text-white transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35] focus-visible:ring-offset-2"
                      >
                        <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
                        <span>Stok Masuk</span>
                      </button>
                    )
                  )}
                </div>
              )}
            </div>

            {/* Banner Umpan Balik */}
            {feedback && (
              <div
                role="status"
                className="flex items-center justify-between gap-3 rounded-xl border border-[#1E6B43]/25 bg-[#E6F4EA] px-4 py-3 text-[14px] text-[#1E6B43]"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="font-medium">{feedback}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  aria-label="Tutup notifikasi sukses"
                  className="rounded-md p-1 hover:bg-[#1E6B43]/10"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Tabel Monitoring Bahan Baku */}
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
          </main>
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E6E3] px-4 py-5 pr-20 text-[13px] text-[#4F5B54] sm:px-6 lg:px-8 lg:pr-20">
          <span>Koperasi Jagung Jaya Abadi · KWT Dahlia Indah</span>
          <span>
            {apiMode === 'database'
              ? 'Terhubung ke database PostgreSQL'
              : apiMode === 'demo'
                ? 'Terhubung ke API (Mode demo server)'
                : 'Data contoh · perubahan hanya berlaku di sesi ini'}
          </span>
        </footer>
      </div>

      {/* Tombol Bantuan Mengambang */}
      <button
        type="button"
        onClick={() => setModal({ type: 'help' })}
        aria-label="Bantuan"
        className="fixed bottom-5 right-5 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-[#1F2937] text-[14px] font-semibold text-[#F9FAFB] shadow-md transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35]"
      >
        ?
      </button>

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

      {/* Modal Tambah Bahan Baku (Khusus Role Admin) */}
      <TambahBahanModal
        open={modal?.type === 'tambah-bahan'}
        canManage={allowManageMaster}
        onClose={() => setModal(null)}
        onSubmit={(item) => handleSaveMasterBahan(item, false)}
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

      {/* Modal Kode 4: Detail Bahan Baku */}
      <DetailBahanModal
        open={modal?.type === 'detail'}
        material={detailMaterial}
        pemakaianList={detailPemakaian}
        penyesuaianList={detailPenyesuaian}
        canAddStock={allowAddStock}
        canAdjust={allowAdjust}
        onClose={() => setModal(null)}
        onOpenHitungUlang={(kodeBahan) =>
          setModal({ type: 'penyesuaian', kodeBahan })
        }
        onOpenStokMasuk={(kodeBahan) =>
          setModal({ type: 'stok-masuk', kodeBahan })
        }
      />

      {/* Modal Pendukung: Lihat Login / Peran */}
      <LoginRoleModal
        open={modal?.type === 'login'}
        users={DEMO_USERS}
        currentUser={currentUser}
        onClose={() => setModal(null)}
        onSelectUser={(user) => {
          setCurrentUser(user);
          setFeedback(
            `Berhasil beralih ke akun ${user.nama} (${user.labelPeran}).`,
          );
        }}
      />

      {/* Modal Pendukung: Master Bahan Baku (A-07) */}
      <MasterBahanModal
        open={modal?.type === 'master'}
        masterBahan={masterBahan}
        canManage={allowManageMaster}
        onClose={() => setModal(null)}
        onSaveMaster={handleSaveMasterBahan}
      />

      {/* Modal Pendukung: Riwayat Aktivitas (E-04) */}
      <RiwayatAktivitasModal
        open={modal?.type === 'riwayat'}
        logs={logs}
        onClose={() => setModal(null)}
      />

      {/* Modal Pendukung: Bantuan */}
      <HelpModal open={modal?.type === 'help'} onClose={() => setModal(null)} />
    </div>
  );
}
