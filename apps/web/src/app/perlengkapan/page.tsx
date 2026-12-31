'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Search, Trash2, X } from 'lucide-react';
import { useKonfirmasi } from '@/components/Konfirmasi';
import { AppShell } from '@/components/AppShell';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { ShowMoreControl } from '@/components/ShowMoreControl';
import { StatusBadge } from '@/components/StatusBadge';
import { useSessionQuery } from '@/features/auth';
import {
  createMasterPerlengkapan,
  createPerlengkapanMasuk,
  createPerlengkapanPenyesuaian,
  deleteMasterPerlengkapan,
  fetchPerlengkapan,
  fetchPerlengkapanLogs,
  fetchPerlengkapanMaster,
  fetchPerlengkapanMasuk,
  fetchPerlengkapanPemakaian,
  fetchPerlengkapanPenyesuaian,
  formatDateId,
  formatNumberId,
  updateMasterPerlengkapan,
  type PenyesuaianPerlengkapanRow,
  type PerlengkapanLogRow,
  type PerlengkapanMasterRow,
  type PerlengkapanMasukRow,
  type PerlengkapanMonitoringItem,
  type PerlengkapanMonitoringResponse,
  type RiwayatPemakaianRow,
} from '@/lib/api';
import { getTodayJakartaIso } from '@/lib/utils';

type ActiveModal =
  | null
  | { type: 'masuk'; kode?: string }
  | { type: 'penyesuaian'; item: PerlengkapanMonitoringItem }
  | { type: 'master'; editItem?: PerlengkapanMonitoringItem };

type HistoryTab = 'masuk' | 'pemakaian' | 'penyesuaian' | 'aktivitas';
const PAGE_SIZE = 10;

function labelAksiPerlengkapan(aksi: string): string {
  const map: Record<string, string> = {
    TAMBAH_MASTER_PERLENGKAPAN: 'Tambah Master',
    UBAH_MASTER_PERLENGKAPAN: 'Edit Info',
    HAPUS_MASTER_PERLENGKAPAN: 'Hapus',
    PERLENGKAPAN_MASUK: 'Barang Masuk',
    HAPUS_PERLENGKAPAN_MASUK: 'Hapus Barang Masuk',
    PENYESUAIAN_STOK_PERLENGKAPAN: 'Edit Stok',
    HAPUS_PENYESUAIAN_STOK_PERLENGKAPAN: 'Hapus Edit Stok',
  };
  return map[aksi] ?? aksi;
}

function ringkasanLogPerlengkapan(log: PerlengkapanLogRow): string {
  const baru = log.data_baru ?? {};
  const lama = log.data_lama ?? {};
  const kode = String(
    baru.kode_perlengkapan ??
      baru.kode_item ??
      lama.kode_perlengkapan ??
      lama.kode_item ??
      '',
  );
  const nama = String(baru.nama_perlengkapan ?? lama.nama_perlengkapan ?? '');
  const prefix = [kode, nama].filter(Boolean).join(' · ');

  if (log.aksi === 'UBAH_MASTER_PERLENGKAPAN') {
    const bagian: string[] = [];
    if (lama.nama_perlengkapan !== baru.nama_perlengkapan) {
      bagian.push(
        `nama: ${String(lama.nama_perlengkapan ?? '-')} → ${String(baru.nama_perlengkapan ?? '-')}`,
      );
    }
    if (lama.kategori !== baru.kategori) {
      bagian.push(
        `kategori: ${String(lama.kategori ?? '-')} → ${String(baru.kategori ?? '-')}`,
      );
    }
    if (lama.satuan !== baru.satuan) {
      bagian.push(
        `satuan: ${String(lama.satuan ?? '-')} → ${String(baru.satuan ?? '-')}`,
      );
    }
    if (lama.stok_minimum !== baru.stok_minimum) {
      bagian.push(
        `stok min: ${formatNumberId(Number(lama.stok_minimum ?? 0))} → ${formatNumberId(Number(baru.stok_minimum ?? 0))}`,
      );
    }
    return prefix + (bagian.length ? ` (${bagian.join(', ')})` : ' (diperbarui)');
  }

  if (log.aksi === 'HAPUS_MASTER_PERLENGKAPAN') {
    return `${prefix || 'Perlengkapan'} — dihapus`;
  }

  if (log.aksi === 'PERLENGKAPAN_MASUK') {
    return `${prefix || 'Perlengkapan'} — masuk +${formatNumberId(Number(baru.jumlah ?? 0))}`;
  }

  if (log.aksi === 'PENYESUAIAN_STOK_PERLENGKAPAN') {
    const selisih = Number(baru.selisih ?? 0);
    const alasan = baru.alasan ? ` · ${String(baru.alasan)}` : '';
    return `${prefix || 'Perlengkapan'} — selisih ${selisih > 0 ? '+' : ''}${formatNumberId(selisih)}${alasan}`;
  }

  if (log.aksi.startsWith('HAPUS_')) {
    return `${prefix || 'Catatan'} — dihapus`;
  }

  return prefix || 'Perubahan tercatat';
}

function formatWaktuLog(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

const INTEGER_UNIT_OPTIONS = [
  'pcs',
  'pasang',
  'lembar',
  'pack',
  'box',
  'roll',
  'buah',
] as const;

const DECIMAL_UNIT_OPTIONS = [
  'meter',
  'cm',
  'kg',
  'gram',
  'liter',
  'ml',
] as const;

const KNOWN_UNIT_OPTIONS = new Set<string>([
  ...INTEGER_UNIT_OPTIONS,
  ...DECIMAL_UNIT_OPTIONS,
]);

const DECIMAL_ALLOWED_UNITS = new Set([
  'kg',
  'kilogram',
  'g',
  'gr',
  'gram',
  'mg',
  'liter',
  'l',
  'ltr',
  'ml',
  'meter',
  'm',
  'cm',
  'mm',
]);

// Countable units (pcs, buah, pasang, etc.) must be whole numbers; measurement units allow decimals
function allowsDecimalForUnit(satuan: string): boolean {
  return DECIMAL_ALLOWED_UNITS.has(satuan.trim().toLowerCase());
}

function formatKategoriLabel(kategori: string): string {
  if (kategori.toLowerCase() === 'apd/higiene') return 'APD / Higiene';
  if (kategori.toLowerCase() === 'pendukung produksi') {
    return 'Pendukung produksi';
  }
  return kategori;
}

export default function PerlengkapanPage() {
  const [modeBadge, setModeBadge] = useState<'demo' | 'database' | undefined>(
    undefined,
  );
  return (
    <AppShell modeBadge={modeBadge}>
      <PerlengkapanContent onModeChange={setModeBadge} />
    </AppShell>
  );
}

function PerlengkapanContent({
  onModeChange,
}: {
  onModeChange: (mode: 'demo' | 'database') => void;
}) {
  const { data: user } = useSessionQuery();
  const role = user?.peran ?? 'PEMBINA';
  const canInputMasuk =
    role === 'ADMIN' || role === 'OPERATOR' || role === 'PENGURUS';
  const canAdjust = role === 'ADMIN' || role === 'PENGURUS';
  const canManageMaster = role === 'ADMIN';
  const hasItemActions = canAdjust || canManageMaster;

  const [monitoring, setMonitoring] =
    useState<PerlengkapanMonitoringResponse | null>(null);
  const [masterItems, setMasterItems] = useState<PerlengkapanMasterRow[]>([]);
  const [secondaryLoaded, setSecondaryLoaded] = useState(false);
  const [riwayatMasuk, setRiwayatMasuk] = useState<PerlengkapanMasukRow[]>([]);
  const [riwayatPemakaian, setRiwayatPemakaian] = useState<
    RiwayatPemakaianRow[]
  >([]);
  const [riwayatPenyesuaian, setRiwayatPenyesuaian] = useState<
    PenyesuaianPerlengkapanRow[]
  >([]);
  const [riwayatAktivitas, setRiwayatAktivitas] = useState<
    PerlengkapanLogRow[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [logsError, setLogsError] = useState<string | null>(null);
  const monitoringRequestRef = useRef(0);
  const secondaryRequestRef = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [kategori, setKategori] = useState('semua');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [historyTab, setHistoryTab] = useState<HistoryTab>('masuk');
  const [stokVisible, setStokVisible] = useState(PAGE_SIZE);
  const [historyVisible, setHistoryVisible] = useState(PAGE_SIZE);
  const [modal, setModal] = useState<ActiveModal>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<PerlengkapanMonitoringItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const { konfirmasi, dialogKonfirmasi } = useKonfirmasi();
  const todayIso = getTodayJakartaIso();
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [masukKode, setMasukKode] = useState('');
  const [masukTanggal, setMasukTanggal] = useState(todayIso);
  const [masukJumlah, setMasukJumlah] = useState('');
  const [masukCatatan, setMasukCatatan] = useState('');

  const [opnameTanggal, setOpnameTanggal] = useState(todayIso);
  const [opnameSelisih, setOpnameSelisih] = useState('');
  const [opnameAlasan, setOpnameAlasan] = useState('');

  const [masterKode, setMasterKode] = useState('');
  const [masterNama, setMasterNama] = useState('');
  const [masterKategori, setMasterKategori] = useState('APD/higiene');
  const [masterSatuan, setMasterSatuan] = useState('pcs');
  const [masterMin, setMasterMin] = useState('20');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadMonitoring = useCallback(async () => {
    const requestId = ++monitoringRequestRef.current;
    setLoading(true);
    setError(null);
    try {
      const mon = await fetchPerlengkapan({
        kategori,
        search: debouncedSearch,
      });
      if (requestId !== monitoringRequestRef.current) return;
      setMonitoring(mon);
      onModeChange(mon.mode);
    } catch (err) {
      if (requestId !== monitoringRequestRef.current) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data perlengkapan dari server.',
      );
    } finally {
      if (requestId === monitoringRequestRef.current) setLoading(false);
    }
  }, [kategori, debouncedSearch, onModeChange]);

  const loadSecondary = useCallback(async () => {
    const requestId = ++secondaryRequestRef.current;
    setLogsError(null);
    const [utama, logs] = await Promise.allSettled([
      Promise.all([
        fetchPerlengkapanMaster(),
        fetchPerlengkapanMasuk(),
        fetchPerlengkapanPemakaian(),
        fetchPerlengkapanPenyesuaian(),
      ]),
      fetchPerlengkapanLogs(),
    ]);
    if (requestId !== secondaryRequestRef.current) return;

    if (utama.status === 'fulfilled') {
      const [masters, masuk, pemakaian, penyesuaian] = utama.value;
      setMasterItems(masters);
      setRiwayatMasuk(masuk);
      setRiwayatPemakaian(pemakaian);
      setRiwayatPenyesuaian(penyesuaian);
    }
    if (logs.status === 'fulfilled') {
      setRiwayatAktivitas(logs.value);
    } else {
      setLogsError(
        logs.reason instanceof Error
          ? logs.reason.message
          : 'Riwayat perubahan gagal dimuat.',
      );
    }
    setSecondaryLoaded(true);
  }, []);

  const loadAll = useCallback(async () => {
    await Promise.all([loadMonitoring(), loadSecondary()]);
  }, [loadMonitoring, loadSecondary]);

  useEffect(() => {
    void loadMonitoring();
  }, [loadMonitoring]);

  useEffect(() => {
    void loadSecondary();
  }, [loadSecondary]);

  useEffect(() => {
    setStokVisible(PAGE_SIZE);
  }, [kategori, debouncedSearch]);

  useEffect(() => {
    setHistoryVisible(PAGE_SIZE);
  }, [historyTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const initialSearch = params.get('search')?.trim();
    if (initialSearch) {
      setSearch(initialSearch);
      setDebouncedSearch(initialSearch);
      if (params.get('aksi') !== 'masuk') {
        window.history.replaceState({}, '', '/perlengkapan');
      }
    }
  }, []);

  useEffect(() => {
    const handleGlobalSearch = (event: Event) => {
      const detail = (event as CustomEvent<{ search?: string }>).detail;
      if (detail?.search) {
        setSearch(detail.search);
        setDebouncedSearch(detail.search);
        setKategori('semua');
        requestAnimationFrame(() => {
          document
            .getElementById('heading-stok-perlengkapan')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    };
    window.addEventListener('icare:perlengkapan-search', handleGlobalSearch);
    return () =>
      window.removeEventListener(
        'icare:perlengkapan-search',
        handleGlobalSearch,
      );
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('aksi') !== 'masuk') return;

    if (!canInputMasuk) {
      window.history.replaceState({}, '', '/perlengkapan');
      return;
    }
    if (!secondaryLoaded) return;

    const defaultKode = masterItems[0]?.kode_perlengkapan || '';
    setMasukKode(defaultKode);
    setModal({ type: 'masuk', kode: defaultKode });
    window.history.replaceState({}, '', '/perlengkapan');
  }, [secondaryLoaded, masterItems, canInputMasuk]);

  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) setModal(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [modal, submitting]);

  const openMasukModal = (kode?: string) => {
    const defaultKode = kode || masterItems[0]?.kode_perlengkapan || '';
    setMasukKode(defaultKode);
    setMasukTanggal(todayIso);
    setMasukJumlah('');
    setMasukCatatan('');
    setFormError(null);
    setModal({ type: 'masuk', kode: defaultKode });
  };

  const openPenyesuaianModal = (item: PerlengkapanMonitoringItem) => {
    setOpnameTanggal(todayIso);
    setOpnameSelisih('');
    setOpnameAlasan('');
    setFormError(null);
    setModal({ type: 'penyesuaian', item });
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
    if (!masukKode) {
      setFormError('Pilih jenis perlengkapan terlebih dahulu.');
      return;
    }
    if (!masukTanggal.trim()) {
      setFormError('Tanggal wajib diisi.');
      return;
    }
    const jumlahNum = Number(masukJumlah);
    const selectedItem =
      masterItems.find((i) => i.kode_perlengkapan === masukKode) ??
      allItems.find((i) => i.kode_perlengkapan === masukKode);
    const satuan = selectedItem?.satuan ?? 'pcs';

    if (
      masukJumlah.trim() === '' ||
      !Number.isFinite(jumlahNum) ||
      jumlahNum <= 0
    ) {
      setFormError('Masukkan jumlah masuk lebih dari 0.');
      return;
    }
    if (!allowsDecimalForUnit(satuan) && !Number.isInteger(jumlahNum)) {
      setFormError(
        `Jumlah masuk untuk satuan ${satuan} harus berupa bilangan bulat (tidak boleh desimal).`,
      );
      return;
    }

    const setuju = await konfirmasi({
      judul: 'Simpan perlengkapan masuk?',
      rincian: [
        ['Perlengkapan', selectedItem?.nama_perlengkapan ?? masukKode],
        ['Tanggal', masukTanggal],
        ['Jumlah masuk', `${formatNumberId(jumlahNum)} ${satuan}`],
      ],
    });
    if (!setuju) return;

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
    if (modal?.type !== 'penyesuaian') return;
    setFormError(null);
    if (!opnameTanggal.trim()) {
      setFormError('Tanggal wajib diisi.');
      return;
    }
    const selisihNum = Number(opnameSelisih);
    const targetItem = modal.item;
    const satuan = targetItem.satuan;

    if (
      opnameSelisih.trim() === '' ||
      !Number.isFinite(selisihNum) ||
      selisihNum === 0
    ) {
      setFormError('Selisih harus berupa angka positif atau negatif (tidak 0).');
      return;
    }
    if (!allowsDecimalForUnit(satuan) && !Number.isInteger(selisihNum)) {
      setFormError(
        `Selisih stok untuk satuan ${satuan} harus berupa bilangan bulat (tidak boleh desimal).`,
      );
      return;
    }
    if (Math.round((targetItem.sisa + selisihNum) * 100) / 100 < 0) {
      setFormError(
        `Stok tidak mencukupi. Sisa saat ini ${formatNumberId(targetItem.sisa)} ${satuan}.`,
      );
      return;
    }
    if (opnameAlasan.trim().length < 3) {
      setFormError('Alasan perubahan stok wajib diisi.');
      return;
    }

    const setuju = await konfirmasi({
      judul: 'Simpan perubahan stok?',
      rincian: [
        ['Perlengkapan', targetItem.nama_perlengkapan],
        ['Selisih', `${selisihNum > 0 ? '+' : ''}${formatNumberId(selisihNum)} ${satuan}`],
        ['Alasan', opnameAlasan.trim()],
      ],
    });
    if (!setuju) return;

    setSubmitting(true);
    try {
      await createPerlengkapanPenyesuaian({
        tanggal: opnameTanggal,
        kode_perlengkapan: targetItem.kode_perlengkapan,
        selisih: selisihNum,
        alasan: opnameAlasan.trim(),
      });
      setModal(null);
      setFeedback(`Stok ${targetItem.nama_perlengkapan} berhasil diperbarui.`);
      await loadAll();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan perubahan stok.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleMasterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const minNum = Number(masterMin);
    const satuanTrimmed = masterSatuan.trim();
    if (!masterKode.trim() || !masterNama.trim() || !satuanTrimmed) {
      setFormError('Kode, nama, dan satuan perlengkapan wajib diisi.');
      return;
    }
    if (
      masterMin.trim() === '' ||
      !Number.isFinite(minNum) ||
      minNum < 0
    ) {
      setFormError('Stok minimum harus berupa angka 0 atau lebih.');
      return;
    }
    if (!allowsDecimalForUnit(satuanTrimmed) && !Number.isInteger(minNum)) {
      setFormError(
        `Stok minimum untuk satuan ${satuanTrimmed} harus berupa bilangan bulat (tidak boleh desimal).`,
      );
      return;
    }

    setSubmitting(true);
    try {
      if (modal?.type === 'master' && modal.editItem) {
        await updateMasterPerlengkapan(modal.editItem.kode_perlengkapan, {
          nama_perlengkapan: masterNama.trim(),
          kategori: masterKategori,
          satuan: satuanTrimmed,
          stok_minimum: minNum,
        });
        setFeedback(`Info ${masterNama.trim()} berhasil diperbarui.`);
      } else {
        await createMasterPerlengkapan({
          kode_perlengkapan: masterKode.trim().toUpperCase(),
          nama_perlengkapan: masterNama.trim(),
          kategori: masterKategori,
          satuan: satuanTrimmed,
          stok_minimum: minNum,
        });
        setFeedback(`Jenis ${masterNama.trim()} berhasil ditambahkan.`);
      }
      setModal(null);
      await loadAll();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan data perlengkapan.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteMaster = (item: PerlengkapanMonitoringItem) => {
    setDeleteError(null);
    setActionError(null);
    setDeleteTarget(item);
  };

  const confirmDeleteMaster = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteMasterPerlengkapan(deleteTarget.kode_perlengkapan);
      const deletedName = deleteTarget.nama_perlengkapan;
      setDeleteTarget(null);
      setFeedback(`Perlengkapan ${deletedName} berhasil dihapus.`);
      await loadAll();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Gagal menghapus perlengkapan.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const allItems = monitoring?.items ?? [];
  const lowOrEmptyCount = monitoring
    ? monitoring.summary.stokMenipis + monitoring.summary.stokHabis
    : null;
  const selectedMasukSatuan =
    (
      masterItems.find((i) => i.kode_perlengkapan === masukKode) ??
      allItems.find((i) => i.kode_perlengkapan === masukKode)
    )?.satuan ?? 'pcs';
  const masukAllowDecimal = allowsDecimalForUnit(selectedMasukSatuan);

  const opnameTargetItem = modal?.type === 'penyesuaian' ? modal.item : null;
  const selectedOpnameSatuan = opnameTargetItem?.satuan ?? 'pcs';
  const opnameAllowDecimal = allowsDecimalForUnit(selectedOpnameSatuan);
  const parsedOpnameSelisih =
    opnameSelisih.trim() === '' ? null : Number(opnameSelisih);
  const opnamePreviewNext =
    opnameTargetItem &&
    parsedOpnameSelisih !== null &&
    Number.isFinite(parsedOpnameSelisih) &&
    parsedOpnameSelisih !== 0
      ? Math.round((opnameTargetItem.sisa + parsedOpnameSelisih) * 100) / 100
      : null;

  const masterSatuanTrimmed = masterSatuan.trim() || 'pcs';
  const masterAllowDecimal = allowsDecimalForUnit(masterSatuanTrimmed);
  const hasCustomMasterSatuan =
    Boolean(masterSatuanTrimmed) &&
    !KNOWN_UNIT_OPTIONS.has(masterSatuanTrimmed.toLowerCase());

  return (
    <>
      <div className="space-y-6">
        {/* Header & tombol aksi utama (rata dan sejajar di HP maupun desktop) */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              Perlengkapan
            </h1>
            <p className="mt-1 text-sm text-zinc-500 sm:text-base">
              Masker, baking paper, handglove, dan headcap produksi.
            </p>
          </div>

          {(canInputMasuk || canManageMaster) && (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              {canInputMasuk && (
                <button
                  type="button"
                  onClick={() => openMasukModal()}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-5 text-sm font-semibold text-white transition hover:bg-[#104A31] active:bg-[#0D3C27] sm:text-base"
                >
                  Catat Barang Masuk
                </button>
              )}
              {canManageMaster && (
                <button
                  type="button"
                  onClick={() => openMasterModal()}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50 active:bg-zinc-100 sm:text-base"
                >
                  Tambah Jenis
                </button>
              )}
            </div>
          )}
        </section>

        {feedback && (
          <div
            role="status"
            className="flex items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-emerald-950"
          >
            <span className="text-sm font-medium sm:text-base">{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Tutup pesan"
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-emerald-800 hover:bg-emerald-100"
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

        {/* 2 Kartu Ringkasan (tegas per kontainer, tanpa menambah metrik baru) */}
        <section
          aria-label="Ringkasan perlengkapan"
          className="grid grid-cols-2 gap-3 sm:gap-4"
        >
          <div className="flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#0B3D26] via-[#0F5132] to-[#198754] p-5 text-white sm:p-6">
            <span className="text-sm font-medium text-emerald-100">
              Total Jenis
            </span>
            <p className="mt-3 text-3xl font-bold tabular-nums sm:text-4xl">
              {monitoring?.summary.totalJenis ?? '–'}
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-5 sm:p-6">
            <span className="text-sm font-medium text-zinc-600">
              Stok Menipis
            </span>
            <p
              className={`mt-3 text-3xl font-bold tabular-nums sm:text-4xl ${
                (lowOrEmptyCount ?? 0) > 0
                  ? 'text-yellow-800'
                  : 'text-zinc-900'
              }`}
            >
              {lowOrEmptyCount ?? '–'}
            </p>
          </div>
        </section>

        {error && (
          <section
            role="alert"
            className="rounded-3xl border border-rose-200 bg-rose-50 p-6"
          >
            <p className="text-base font-semibold text-rose-800">
              Gagal memuat data perlengkapan
            </p>
            <p className="mt-1 text-sm text-rose-700">{error}</p>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-rose-300 bg-white px-5 text-sm font-semibold text-rose-800 hover:bg-rose-100"
            >
              Coba lagi
            </button>
          </section>
        )}

        {/* Kontainer Stok Perlengkapan Saat Ini */}
        <section
          aria-labelledby="heading-stok-perlengkapan"
          className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white"
        >
          <div className="flex flex-col gap-4 border-b border-zinc-200/80 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <h2
              id="heading-stok-perlengkapan"
              className="text-lg font-bold text-zinc-900"
            >
              Stok Saat Ini
            </h2>

            <div className="grid grid-cols-1 gap-2 sm:flex sm:items-center">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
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
                  className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white pl-10 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-600 focus:outline-none sm:w-56 sm:rounded-full"
                />
              </div>

              <label htmlFor="filter-kategori" className="sr-only">
                Filter kategori perlengkapan
              </label>
              <select
                id="filter-kategori"
                value={kategori}
                onChange={(e) => setKategori(e.target.value)}
                className="h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 py-0 text-sm leading-normal text-zinc-900 focus:border-emerald-600 focus:outline-none sm:w-auto sm:rounded-full"
              >
                <option value="semua">Semua kategori</option>
                <option value="APD/higiene">APD / Higiene</option>
                <option value="pendukung produksi">Pendukung produksi</option>
              </select>
            </div>
          </div>

          {loading && !monitoring ? (
            <p className="p-8 text-center text-base text-zinc-500">
              Memuat stok perlengkapan...
            </p>
          ) : !monitoring ? (
            <p className="p-8 text-center text-base text-zinc-500">
              Data stok belum bisa dimuat.
            </p>
          ) : allItems.length === 0 ? (
            <p className="p-8 text-center text-base text-zinc-500">
              Tidak ada perlengkapan yang sesuai dengan pencarian.
            </p>
          ) : (
            <>
              {/* Mobile & Tablet cards (1 col phone, 2 col tablet/compact desktop) */}
              <ul className="divide-y divide-zinc-100 md:grid md:grid-cols-2 md:gap-4 md:divide-y-0 md:p-5 xl:hidden">
                {allItems.slice(0, stokVisible).map((item) => (
                  <li
                    key={item.kode_perlengkapan}
                    className="flex flex-col justify-between space-y-3 p-5 md:rounded-2xl md:border md:border-zinc-200/80 md:bg-zinc-50/30 md:p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-base font-semibold text-zinc-900">
                        {item.nama_perlengkapan}
                      </p>
                      <p className="shrink-0 text-base font-bold tabular-nums text-zinc-900">
                        {formatNumberId(item.sisa)} {item.satuan}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 text-zinc-500 tabular-nums">
                        Min {formatNumberId(item.stok_minimum)} {item.satuan} ·{' '}
                        {formatKategoriLabel(item.kategori)}
                      </span>
                      <StatusBadge status={item.status} />
                    </div>

                    <p className="rounded-xl bg-zinc-50 px-3 py-2 text-xs tabular-nums text-zinc-600">
                      Masuk {formatNumberId(item.total_masuk)} · Terpakai{' '}
                      {formatNumberId(item.total_terpakai)} · Rusak{' '}
                      {formatNumberId(item.total_rusak)}
                    </p>

                    {hasItemActions && (
                      <div className="grid grid-cols-2 gap-2">
                        {canAdjust && (
                          <button
                            type="button"
                            onClick={() => openPenyesuaianModal(item)}
                            className={`min-h-[44px] cursor-pointer rounded-full border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50 active:bg-zinc-100 ${
                              !canManageMaster ? 'col-span-2' : ''
                            }`}
                          >
                            Edit Stok
                          </button>
                        )}
                        {canManageMaster && (
                          <>
                            <button
                              type="button"
                              onClick={() => openMasterModal(item)}
                              className="min-h-[44px] cursor-pointer rounded-full border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 active:bg-zinc-100"
                            >
                              Edit Info
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMaster(item)}
                              className="col-span-2 min-h-[44px] w-full cursor-pointer rounded-full border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 active:bg-rose-100"
                            >
                              Hapus
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>

              {/* Desktop table (wide viewport where all 9 columns fit cleanly) */}
              <div className="hidden overflow-x-auto xl:block">
                <table className="w-full text-left text-sm 2xl:text-base">
                  <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-4 py-3.5 font-semibold 2xl:px-6 2xl:py-4">
                        Perlengkapan
                      </th>
                      <th className="px-2.5 py-3.5 text-right font-semibold whitespace-nowrap 2xl:px-4 2xl:py-4">
                        Masuk
                      </th>
                      <th className="px-2.5 py-3.5 text-right font-semibold whitespace-nowrap 2xl:px-4 2xl:py-4">
                        Terpakai
                      </th>
                      <th className="px-2.5 py-3.5 text-right font-semibold whitespace-nowrap 2xl:px-4 2xl:py-4">
                        Rusak
                      </th>
                      <th className="px-2.5 py-3.5 text-right font-semibold whitespace-nowrap 2xl:px-4 2xl:py-4">
                        Sisa
                      </th>
                      <th className="px-2.5 py-3.5 text-right font-semibold whitespace-nowrap 2xl:px-4 2xl:py-4">
                        Min
                      </th>
                      <th className="px-2.5 py-3.5 font-semibold whitespace-nowrap 2xl:px-4 2xl:py-4">
                        Satuan
                      </th>
                      <th className="px-2.5 py-3.5 font-semibold whitespace-nowrap 2xl:px-4 2xl:py-4">
                        Status
                      </th>
                      {hasItemActions && (
                        <th className="px-4 py-3.5 text-right font-semibold whitespace-nowrap 2xl:px-6 2xl:py-4">
                          Tindakan
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {allItems.slice(0, stokVisible).map((item) => (
                      <tr
                        key={item.kode_perlengkapan}
                        className="align-middle transition hover:bg-emerald-50/35"
                      >
                        <td className="px-4 py-3.5 2xl:px-6 2xl:py-4">
                          <div className="font-medium text-zinc-900">
                            {item.nama_perlengkapan}
                          </div>
                          <div className="text-xs text-zinc-500">
                            {formatKategoriLabel(item.kategori)}
                          </div>
                        </td>
                        <td className="px-2.5 py-3.5 text-right tabular-nums text-zinc-500 whitespace-nowrap 2xl:px-4 2xl:py-4">
                          {formatNumberId(item.total_masuk)}
                        </td>
                        <td className="px-2.5 py-3.5 text-right tabular-nums text-zinc-500 whitespace-nowrap 2xl:px-4 2xl:py-4">
                          {formatNumberId(item.total_terpakai)}
                        </td>
                        <td className="px-2.5 py-3.5 text-right tabular-nums text-zinc-500 whitespace-nowrap 2xl:px-4 2xl:py-4">
                          {formatNumberId(item.total_rusak)}
                        </td>
                        <td className="px-2.5 py-3.5 text-right font-bold tabular-nums text-zinc-900 whitespace-nowrap 2xl:px-4 2xl:py-4">
                          {formatNumberId(item.sisa)}
                        </td>
                        <td className="px-2.5 py-3.5 text-right tabular-nums text-zinc-500 whitespace-nowrap 2xl:px-4 2xl:py-4">
                          {formatNumberId(item.stok_minimum)}
                        </td>
                        <td className="px-2.5 py-3.5 text-sm text-zinc-500 whitespace-nowrap 2xl:px-4 2xl:py-4">
                          {item.satuan}
                        </td>
                        <td className="px-2.5 py-3.5 whitespace-nowrap 2xl:px-4 2xl:py-4">
                          <StatusBadge status={item.status} />
                        </td>
                        {hasItemActions && (
                          <td className="px-4 py-3.5 text-right whitespace-nowrap 2xl:px-6 2xl:py-4">
                            <div className="inline-flex items-center gap-1.5">
                              {canAdjust && (
                                <button
                                  type="button"
                                  onClick={() => openPenyesuaianModal(item)}
                                  className="min-h-[40px] cursor-pointer rounded-full border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50 2xl:px-3.5"
                                >
                                  Edit Stok
                                </button>
                              )}
                              {canManageMaster && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openMasterModal(item)}
                                    className="min-h-[40px] cursor-pointer rounded-full px-2.5 text-sm font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 2xl:px-3"
                                  >
                                    Edit Info
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteMaster(item)}
                                    aria-label={`Hapus master ${item.kode_perlengkapan}`}
                                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 2xl:px-4"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    Hapus
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ShowMoreControl
                shownCount={Math.min(stokVisible, allItems.length)}
                totalCount={allItems.length}
                pageSize={PAGE_SIZE}
                itemLabel="perlengkapan"
                onShowMore={() => setStokVisible((prev) => prev + PAGE_SIZE)}
                onShowLess={() => setStokVisible(PAGE_SIZE)}
              />
            </>
          )}
        </section>

        {/* Kontainer Riwayat Transaksi */}
        <section
          aria-labelledby="heading-riwayat"
          className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white"
        >
          <div className="flex flex-col gap-4 border-b border-zinc-200/80 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <h2
              id="heading-riwayat"
              className="text-lg font-bold text-zinc-900"
            >
              {historyTab === 'masuk' && 'Riwayat Barang Masuk'}
              {historyTab === 'pemakaian' && 'Riwayat Pemakaian'}
              {historyTab === 'penyesuaian' && 'Riwayat Edit Stok'}
              {historyTab === 'aktivitas' && 'Riwayat Perubahan & Hapus'}
            </h2>

            <div
              role="tablist"
              aria-label="Jenis riwayat perlengkapan"
              className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
            >
              {(
                [
                  {
                    key: 'masuk',
                    mobileLabel: 'Masuk',
                    desktopLabel: 'Masuk',
                    count: riwayatMasuk.length,
                  },
                  {
                    key: 'pemakaian',
                    mobileLabel: 'Pakai',
                    desktopLabel: 'Pemakaian',
                    count: riwayatPemakaian.length,
                  },
                  {
                    key: 'penyesuaian',
                    mobileLabel: 'Edit Stok',
                    desktopLabel: 'Edit Stok',
                    count: riwayatPenyesuaian.length,
                  },
                  {
                    key: 'aktivitas',
                    mobileLabel: 'Perubahan',
                    desktopLabel: 'Perubahan',
                    count: riwayatAktivitas.length,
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
                    className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full px-3 text-xs font-semibold whitespace-nowrap transition sm:px-4 sm:text-sm ${
                      active
                        ? 'bg-[#155E3E] text-white'
                        : 'border border-zinc-200 bg-white text-zinc-600 hover:border-emerald-200 hover:text-[#155E3E]'
                    }`}
                  >
                    <span className="sm:hidden">
                      {tab.mobileLabel} ({tab.count})
                    </span>
                    <span className="hidden sm:inline">
                      {tab.desktopLabel} ({tab.count})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div key={historyTab} className="animate-tab-enter min-h-[220px]">
            {!monitoring ? (
              <p className="p-8 text-center text-base text-zinc-500">
                {loading ? 'Memuat riwayat...' : 'Riwayat belum bisa dimuat.'}
              </p>
            ) : (
              <>
            {historyTab === 'masuk' &&
              (riwayatMasuk.length === 0 ? (
                <p className="p-8 text-center text-base text-zinc-500">
                  Belum ada riwayat barang masuk.
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-zinc-100 lg:hidden">
                    {riwayatMasuk.slice(0, historyVisible).map((row) => (
                      <li key={row.id} className="p-5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="min-w-0 truncate text-base font-semibold text-zinc-900">
                            {row.nama_perlengkapan}
                          </p>
                          <p className="shrink-0 text-base font-bold tabular-nums text-zinc-900">
                            +{formatNumberId(row.jumlah)} {row.satuan}
                          </p>
                        </div>
                        <p className="mt-1 text-sm text-zinc-500">
                          {formatDateId(row.tanggal)}
                          {row.catatan ? ` · ${row.catatan}` : ''}
                        </p>
                      </li>
                    ))}
                  </ul>

                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full text-left text-base">
                      <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                        <tr>
                          <th className="w-[160px] px-6 py-4 font-semibold whitespace-nowrap">
                            Tanggal
                          </th>
                          <th className="w-[220px] px-4 py-4 font-semibold">
                            Perlengkapan
                          </th>
                          <th className="w-[140px] px-4 py-4 text-right font-semibold whitespace-nowrap">
                            Jumlah
                          </th>
                          <th className="px-6 py-4 font-semibold">Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {riwayatMasuk.slice(0, historyVisible).map((row) => (
                          <tr
                            key={row.id}
                            className="transition hover:bg-emerald-50/35"
                          >
                            <td className="px-6 py-4 tabular-nums text-zinc-500 whitespace-nowrap">
                              {formatDateId(row.tanggal)}
                            </td>
                            <td className="px-4 py-4 font-medium text-zinc-900">
                              {row.nama_perlengkapan}
                            </td>
                            <td className="px-4 py-4 text-right font-bold tabular-nums text-zinc-900 whitespace-nowrap">
                              +{formatNumberId(row.jumlah)} {row.satuan}
                            </td>
                            <td className="px-6 py-4 text-sm text-zinc-600">
                              {row.catatan || '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <ShowMoreControl
                    shownCount={Math.min(historyVisible, riwayatMasuk.length)}
                    totalCount={riwayatMasuk.length}
                    pageSize={PAGE_SIZE}
                    itemLabel="catatan barang masuk"
                    onShowMore={() =>
                      setHistoryVisible((prev) => prev + PAGE_SIZE)
                    }
                    onShowLess={() => setHistoryVisible(PAGE_SIZE)}
                  />
                </>
              ))}

            {historyTab === 'pemakaian' &&
              (riwayatPemakaian.length === 0 ? (
                <p className="p-8 text-center text-base text-zinc-500">
                  Belum ada riwayat pemakaian dari batch produksi.
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-zinc-100 lg:hidden">
                    {riwayatPemakaian.slice(0, historyVisible).map((row) => (
                      <li key={row.id} className="p-5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="min-w-0 truncate text-base font-semibold text-zinc-900">
                            {row.nama_perlengkapan}
                          </p>
                          <p className="shrink-0 text-base font-bold tabular-nums text-zinc-900">
                            {formatNumberId(row.jumlah_terpakai)} {row.satuan}
                          </p>
                        </div>
                        <p className="mt-1 text-sm text-zinc-500">
                          {row.kode_batch} · {formatDateId(row.tanggal_produksi)}
                          {row.jumlah_rusak > 0
                            ? ` · Rusak ${formatNumberId(row.jumlah_rusak)}`
                            : ''}
                        </p>
                      </li>
                    ))}
                  </ul>

                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full text-left text-base">
                      <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                        <tr>
                          <th className="w-[170px] px-6 py-4 font-semibold whitespace-nowrap">
                            Batch
                          </th>
                          <th className="w-[150px] px-4 py-4 font-semibold whitespace-nowrap">
                            Tanggal
                          </th>
                          <th className="px-4 py-4 font-semibold">
                            Perlengkapan
                          </th>
                          <th className="w-[140px] px-4 py-4 text-right font-semibold whitespace-nowrap">
                            Terpakai
                          </th>
                          <th className="w-[120px] px-6 py-4 text-right font-semibold whitespace-nowrap">
                            Rusak
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {riwayatPemakaian.slice(0, historyVisible).map((row) => (
                          <tr
                            key={row.id}
                            className="transition hover:bg-emerald-50/35"
                          >
                            <td className="px-6 py-4 font-mono font-semibold text-zinc-900 whitespace-nowrap">
                              {row.kode_batch}
                            </td>
                            <td className="px-4 py-4 tabular-nums text-zinc-500 whitespace-nowrap">
                              {formatDateId(row.tanggal_produksi)}
                            </td>
                            <td className="px-4 py-4 text-zinc-900">
                              {row.nama_perlengkapan}
                            </td>
                            <td className="px-4 py-4 text-right font-bold tabular-nums text-zinc-900 whitespace-nowrap">
                              {formatNumberId(row.jumlah_terpakai)} {row.satuan}
                            </td>
                            <td className="px-6 py-4 text-right tabular-nums text-zinc-500 whitespace-nowrap">
                              {formatNumberId(row.jumlah_rusak)} {row.satuan}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <ShowMoreControl
                    shownCount={Math.min(
                      historyVisible,
                      riwayatPemakaian.length,
                    )}
                    totalCount={riwayatPemakaian.length}
                    pageSize={PAGE_SIZE}
                    itemLabel="catatan pemakaian"
                    onShowMore={() =>
                      setHistoryVisible((prev) => prev + PAGE_SIZE)
                    }
                    onShowLess={() => setHistoryVisible(PAGE_SIZE)}
                  />
                </>
              ))}

            {historyTab === 'penyesuaian' &&
              (riwayatPenyesuaian.length === 0 ? (
                <p className="p-8 text-center text-base text-zinc-500">
                  Belum ada riwayat perubahan stok.
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-zinc-100 lg:hidden">
                    {riwayatPenyesuaian.slice(0, historyVisible).map((row) => (
                      <li key={row.id} className="p-5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="min-w-0 truncate text-base font-semibold text-zinc-900">
                            {row.nama_perlengkapan}
                          </p>
                          <p className="shrink-0 text-base font-bold tabular-nums text-zinc-900">
                            {row.selisih > 0 ? '+' : ''}
                            {formatNumberId(row.selisih)} {row.satuan}
                          </p>
                        </div>
                        <p className="mt-1 text-sm text-zinc-500">
                          {formatDateId(row.tanggal)} · {row.alasan}
                        </p>
                      </li>
                    ))}
                  </ul>

                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full text-left text-base">
                      <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                        <tr>
                          <th className="w-[160px] px-6 py-4 font-semibold whitespace-nowrap">
                            Tanggal
                          </th>
                          <th className="w-[220px] px-4 py-4 font-semibold">
                            Perlengkapan
                          </th>
                          <th className="w-[140px] px-4 py-4 text-right font-semibold whitespace-nowrap">
                            Selisih
                          </th>
                          <th className="px-6 py-4 font-semibold">Alasan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {riwayatPenyesuaian.slice(0, historyVisible).map((row) => (
                          <tr
                            key={row.id}
                            className="transition hover:bg-emerald-50/35"
                          >
                            <td className="px-6 py-4 tabular-nums text-zinc-500 whitespace-nowrap">
                              {formatDateId(row.tanggal)}
                            </td>
                            <td className="px-4 py-4 font-medium text-zinc-900">
                              {row.nama_perlengkapan}
                            </td>
                            <td className="px-4 py-4 text-right font-bold tabular-nums text-zinc-900 whitespace-nowrap">
                              {row.selisih > 0 ? '+' : ''}
                              {formatNumberId(row.selisih)} {row.satuan}
                            </td>
                            <td className="px-6 py-4 text-sm text-zinc-600">
                              {row.alasan}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <ShowMoreControl
                    shownCount={Math.min(
                      historyVisible,
                      riwayatPenyesuaian.length,
                    )}
                    totalCount={riwayatPenyesuaian.length}
                    pageSize={PAGE_SIZE}
                    itemLabel="catatan edit stok"
                    onShowMore={() =>
                      setHistoryVisible((prev) => prev + PAGE_SIZE)
                    }
                    onShowLess={() => setHistoryVisible(PAGE_SIZE)}
                  />
                </>
              ))}

            {historyTab === 'aktivitas' &&
              (riwayatAktivitas.length === 0 ? (
                <p className="p-8 text-center text-base text-zinc-500">
                  {logsError
                    ? `Riwayat gagal dimuat: ${logsError}`
                    : 'Belum ada riwayat perubahan atau penghapusan.'}
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-zinc-100 lg:hidden">
                    {riwayatAktivitas.slice(0, historyVisible).map((row) => (
                      <li key={row.id} className="p-5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              row.aksi.startsWith('HAPUS_')
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            {labelAksiPerlengkapan(row.aksi)}
                          </span>
                          <span className="shrink-0 text-xs tabular-nums text-zinc-500">
                            {formatWaktuLog(row.waktu)}
                          </span>
                        </div>
                        <p className="mt-2 text-sm font-medium text-zinc-900">
                          {ringkasanLogPerlengkapan(row)}
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">
                          Oleh {row.nama_pengguna}
                          {row.peran_pengguna ? ` (${row.peran_pengguna})` : ''}
                        </p>
                      </li>
                    ))}
                  </ul>

                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full text-left text-base">
                      <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                        <tr>
                          <th className="w-[180px] px-6 py-4 font-semibold whitespace-nowrap">
                            Waktu
                          </th>
                          <th className="w-[180px] px-4 py-4 font-semibold whitespace-nowrap">
                            Aksi
                          </th>
                          <th className="px-4 py-4 font-semibold">Rincian</th>
                          <th className="w-[180px] px-6 py-4 font-semibold whitespace-nowrap">
                            Pengguna
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {riwayatAktivitas.slice(0, historyVisible).map((row) => (
                          <tr
                            key={row.id}
                            className="transition hover:bg-emerald-50/35"
                          >
                            <td className="px-6 py-4 text-sm tabular-nums text-zinc-500 whitespace-nowrap">
                              {formatWaktuLog(row.waktu)}
                            </td>
                            <td className="px-4 py-4 whitespace-nowrap">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  row.aksi.startsWith('HAPUS_')
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-emerald-50 text-emerald-800'
                                }`}
                              >
                                {labelAksiPerlengkapan(row.aksi)}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-sm text-zinc-800">
                              {ringkasanLogPerlengkapan(row)}
                            </td>
                            <td className="px-6 py-4 text-sm text-zinc-600 whitespace-nowrap">
                              {row.nama_pengguna}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <ShowMoreControl
                    shownCount={Math.min(
                      historyVisible,
                      riwayatAktivitas.length,
                    )}
                    totalCount={riwayatAktivitas.length}
                    pageSize={PAGE_SIZE}
                    itemLabel="riwayat perubahan"
                    onShowMore={() =>
                      setHistoryVisible((prev) => prev + PAGE_SIZE)
                    }
                    onShowLess={() => setHistoryVisible(PAGE_SIZE)}
                  />
                </>
              ))}
              </>
            )}
          </div>
        </section>
      </div>

      {/* Modal Form */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setModal(null);
          }}
        >
          <div className="w-full max-w-lg rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-zinc-200/80 pb-4">
              <h2 className="text-lg font-bold text-zinc-900">
                {modal.type === 'masuk' && 'Catat Barang Masuk'}
                {modal.type === 'penyesuaian' &&
                  `Edit Stok — ${modal.item.nama_perlengkapan}`}
                {modal.type === 'master' &&
                  (modal.editItem
                    ? `Edit Info ${modal.editItem.nama_perlengkapan}`
                    : 'Tambah Jenis Perlengkapan')}
              </h2>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  if (!submitting) setModal(null);
                }}
                aria-label="Tutup form"
                className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800"
              >
                {formError}
              </div>
            )}

            {modal.type === 'masuk' && (
              <form
                onSubmit={handleMasukSubmit}
                noValidate
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="masuk-kode"
                    className="mb-2 block text-sm font-semibold text-zinc-900"
                  >
                    Jenis perlengkapan
                  </label>
                  <select
                    id="masuk-kode"
                    value={masukKode}
                    onChange={(e) => setMasukKode(e.target.value)}
                    disabled={masterItems.length === 0}
                    className="h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 py-0 text-sm leading-normal text-zinc-900 focus:border-emerald-600 focus:outline-none disabled:bg-zinc-100 sm:text-base"
                  >
                    {masterItems.length === 0 ? (
                      <option value="" disabled>
                        Belum ada jenis perlengkapan
                      </option>
                    ) : (
                      masterItems.map((item) => (
                        <option
                          key={item.kode_perlengkapan}
                          value={item.kode_perlengkapan}
                        >
                          {item.nama_perlengkapan} ({item.satuan})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="masuk-tanggal"
                      className="mb-2 block text-sm font-semibold text-zinc-900"
                    >
                      Tanggal
                    </label>
                    <input
                      id="masuk-tanggal"
                      type="date"
                      required
                      value={masukTanggal}
                      onChange={(e) => setMasukTanggal(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 px-4 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:text-base"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="masuk-jumlah"
                      className="mb-2 block text-sm font-semibold text-zinc-900"
                    >
                      Jumlah masuk
                    </label>
                    <input
                      id="masuk-jumlah"
                      type="number"
                      step={masukAllowDecimal ? '0.01' : '1'}
                      min={masukAllowDecimal ? '0.01' : '1'}
                      inputMode={masukAllowDecimal ? 'decimal' : 'numeric'}
                      required
                      value={masukJumlah}
                      onChange={(e) => setMasukJumlah(e.target.value)}
                      placeholder={
                        masukAllowDecimal ? 'Contoh: 2.5' : 'Contoh: 50'
                      }
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 px-4 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:text-base"
                    />
                    <p className="mt-1 text-xs text-zinc-500">
                      {masukAllowDecimal
                        ? `Satuan ${selectedMasukSatuan} boleh memakai desimal.`
                        : `Satuan ${selectedMasukSatuan} harus angka bulat.`}
                    </p>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="masuk-catatan"
                    className="mb-2 block text-sm font-semibold text-zinc-900"
                  >
                    Catatan (opsional)
                  </label>
                  <input
                    id="masuk-catatan"
                    type="text"
                    value={masukCatatan}
                    onChange={(e) => setMasukCatatan(e.target.value)}
                    placeholder="Contoh: Pembelian toko alat dapur"
                    className="min-h-[44px] w-full rounded-2xl border border-zinc-200 px-4 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:text-base"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 sm:flex sm:justify-end">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      if (!submitting) setModal(null);
                    }}
                    className="min-h-[44px] cursor-pointer rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !masukKode}
                    className="min-h-[44px] cursor-pointer rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              </form>
            )}

            {modal.type === 'penyesuaian' && (
              <form
                onSubmit={handlePenyesuaianSubmit}
                noValidate
                className="space-y-4"
              >
                <div className="flex items-center justify-between rounded-2xl bg-zinc-50 px-4 py-3 text-sm">
                  <span className="text-zinc-600">Stok saat ini</span>
                  <span className="font-bold tabular-nums text-zinc-900">
                    {formatNumberId(modal.item.sisa)} {modal.item.satuan}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="opname-tanggal"
                      className="mb-2 block text-sm font-semibold text-zinc-900"
                    >
                      Tanggal
                    </label>
                    <input
                      id="opname-tanggal"
                      type="date"
                      required
                      value={opnameTanggal}
                      onChange={(e) => setOpnameTanggal(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 px-4 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:text-base"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="opname-selisih"
                      className="mb-2 block text-sm font-semibold text-zinc-900"
                    >
                      Selisih (+ tambah / - kurang)
                    </label>
                    <input
                      id="opname-selisih"
                      type="number"
                      step={opnameAllowDecimal ? '0.01' : '1'}
                      inputMode={opnameAllowDecimal ? 'decimal' : 'numeric'}
                      required
                      value={opnameSelisih}
                      onChange={(e) => setOpnameSelisih(e.target.value)}
                      placeholder={
                        opnameAllowDecimal
                          ? 'Contoh: -1.5 atau 2.5'
                          : 'Contoh: -5 atau 10'
                      }
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 px-4 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:text-base"
                    />
                    <p className="mt-1 text-xs text-zinc-500">
                      {opnameAllowDecimal
                        ? `Satuan ${selectedOpnameSatuan} boleh memakai desimal.`
                        : `Satuan ${selectedOpnameSatuan} harus angka bulat.`}
                    </p>
                  </div>
                </div>

                {opnamePreviewNext !== null && (
                  <div
                    className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm ${
                      opnamePreviewNext < 0
                        ? 'border-rose-200 bg-rose-50 text-rose-800'
                        : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                    }`}
                  >
                    <span>
                      {opnamePreviewNext < 0
                        ? 'Stok tidak boleh kurang dari 0'
                        : 'Stok setelah diubah'}
                    </span>
                    <span className="font-bold tabular-nums">
                      {formatNumberId(opnamePreviewNext)} {modal.item.satuan}
                    </span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="opname-alasan"
                    className="mb-2 block text-sm font-semibold text-zinc-900"
                  >
                    Alasan perubahan stok (wajib)
                  </label>
                  <input
                    id="opname-alasan"
                    type="text"
                    required
                    value={opnameAlasan}
                    onChange={(e) => setOpnameAlasan(e.target.value)}
                    placeholder="Contoh: Hasil hitung fisik gudang"
                    className="min-h-[44px] w-full rounded-2xl border border-zinc-200 px-4 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:text-base"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 sm:flex sm:justify-end">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      if (!submitting) setModal(null);
                    }}
                    className="min-h-[44px] cursor-pointer rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      (opnamePreviewNext !== null && opnamePreviewNext < 0)
                    }
                    className="min-h-[44px] cursor-pointer rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              </form>
            )}

            {modal.type === 'master' && (
              <form
                onSubmit={handleMasterSubmit}
                noValidate
                className="space-y-4"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="master-kode"
                      className="mb-2 block text-sm font-semibold text-zinc-900"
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
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 px-4 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none disabled:bg-zinc-100 sm:text-base"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="master-nama"
                      className="mb-2 block text-sm font-semibold text-zinc-900"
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
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 px-4 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:text-base"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="master-kategori"
                      className="mb-2 block text-sm font-semibold text-zinc-900"
                    >
                      Kategori
                    </label>
                    <select
                      id="master-kategori"
                      value={masterKategori}
                      onChange={(e) => setMasterKategori(e.target.value)}
                      className="h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-3 py-0 text-sm leading-normal text-zinc-900 focus:border-emerald-600 focus:outline-none sm:text-base"
                    >
                      <option value="APD/higiene">APD / Higiene</option>
                      <option value="pendukung produksi">
                        Pendukung produksi
                      </option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="master-satuan"
                      className="mb-2 block text-sm font-semibold text-zinc-900"
                    >
                      Satuan
                    </label>
                    <select
                      id="master-satuan"
                      required
                      value={masterSatuan}
                      onChange={(e) => setMasterSatuan(e.target.value)}
                      className="h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-3 py-0 text-sm leading-normal text-zinc-900 focus:border-emerald-600 focus:outline-none sm:text-base"
                    >
                      {hasCustomMasterSatuan && (
                        <option value={masterSatuan}>{masterSatuan}</option>
                      )}
                      <optgroup label="Satuan bulat">
                        {INTEGER_UNIT_OPTIONS.map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Satuan desimal">
                        {DECIMAL_UNIT_OPTIONS.map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="master-min"
                      className="mb-2 block text-sm font-semibold text-zinc-900"
                    >
                      Stok minimum
                    </label>
                    <input
                      id="master-min"
                      type="number"
                      step={masterAllowDecimal ? '0.01' : '1'}
                      min="0"
                      inputMode={masterAllowDecimal ? 'decimal' : 'numeric'}
                      required
                      value={masterMin}
                      onChange={(e) => setMasterMin(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-zinc-200 px-4 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none sm:text-base"
                    />
                    <p className="mt-1 text-xs text-zinc-500">
                      {masterAllowDecimal
                        ? `Satuan ${masterSatuanTrimmed} boleh desimal.`
                        : `Satuan ${masterSatuanTrimmed} harus angka bulat.`}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 sm:flex sm:justify-end">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      if (!submitting) setModal(null);
                    }}
                    className="min-h-[44px] cursor-pointer rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] cursor-pointer rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {dialogKonfirmasi}

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget
            ? `Hapus ${deleteTarget.nama_perlengkapan}?`
            : 'Hapus perlengkapan?'
        }
        description={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus ${deleteTarget.nama_perlengkapan} (${deleteTarget.kode_perlengkapan})? Riwayat transaksi yang pernah tercatat tetap tersimpan.`
            : ''
        }
        loading={deleting}
        error={deleteError}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => void confirmDeleteMaster()}
      />
    </>
  );
}
