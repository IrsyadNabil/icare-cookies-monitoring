'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  PERAN,
  PERAN_LABELS,
  type ManagedUser,
  type PeranType,
  type UserActivityLog,
} from '@cookies/shared';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Pencil,
  Search,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { ShowMoreControl } from '@/components/ShowMoreControl';
import { AUTH_ME_QUERY_KEY, useSessionQuery } from '@/features/auth';
import {
  createUserApi,
  deleteUserApi,
  fetchUserLogs,
  fetchUsers,
  updateUserApi,
} from '../api';

const PERAN_DESCRIPTIONS: Record<PeranType, string> = {
  ADMIN: 'Akses penuh: master data, operasional, laporan, dan kelola akun.',
  OPERATOR: 'Input stok masuk, catat produksi batch, dan catat produk keluar.',
  PENGURUS: 'Monitor stok, penyesuaian stok (opname), produksi, dan laporan.',
  PEMBINA: 'Akses baca (view-only) untuk dashboard, stok, dan laporan.',
};

const PERAN_BADGE_STYLES: Record<PeranType, string> = {
  ADMIN: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  OPERATOR: 'bg-sky-100 text-sky-900 border-sky-200',
  PENGURUS: 'bg-amber-100 text-amber-900 border-amber-200',
  PEMBINA: 'bg-purple-100 text-purple-900 border-purple-200',
};

type FormModalState =
  | null
  | { mode: 'create' }
  | { mode: 'edit'; user: ManagedUser };

function getInitials(nama: string): string {
  const parts = nama.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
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

function labelAksiUser(aksi: string): string {
  const map: Record<string, string> = {
    TAMBAH_PENGGUNA: 'Tambah Akun',
    UBAH_PENGGUNA: 'Edit Akun',
    HAPUS_PENGGUNA: 'Hapus Akun',
  };
  return map[aksi] ?? aksi;
}

function ringkasanLogUser(log: UserActivityLog): string {
  const baru = log.data_baru ?? {};
  const lama = log.data_lama ?? {};
  const username = String(baru.username ?? lama.username ?? '');
  const nama = String(baru.nama ?? lama.nama ?? '');
  const prefix = [nama, username ? `@${username}` : ''].filter(Boolean).join(' · ');

  if (log.aksi === 'TAMBAH_PENGGUNA') {
    const peran = baru.peran as PeranType | undefined;
    return `${prefix} — peran ${peran ? PERAN_LABELS[peran] : String(baru.peran ?? '-')}`;
  }

  if (log.aksi === 'HAPUS_PENGGUNA') {
    const peran = (lama.peran ?? baru.peran) as PeranType | undefined;
    return `${prefix} (${peran ? PERAN_LABELS[peran] : '-'}) — dihapus`;
  }

  if (log.aksi === 'UBAH_PENGGUNA') {
    const perubahan: string[] = [];
    if (lama.nama !== baru.nama) {
      perubahan.push(`nama: ${String(lama.nama ?? '-')} → ${String(baru.nama ?? '-')}`);
    }
    if (lama.peran !== baru.peran) {
      const pLama = lama.peran as PeranType | undefined;
      const pBaru = baru.peran as PeranType | undefined;
      perubahan.push(
        `peran: ${pLama ? PERAN_LABELS[pLama] : '-'} → ${pBaru ? PERAN_LABELS[pBaru] : '-'}`,
      );
    }
    if (lama.status_aktif !== baru.status_aktif) {
      perubahan.push(
        `status: ${lama.status_aktif ? 'Aktif' : 'Nonaktif'} → ${baru.status_aktif ? 'Aktif' : 'Nonaktif'}`,
      );
    }
    if (baru.password_diubah) {
      perubahan.push('kata sandi diperbarui');
    }
    return prefix + (perubahan.length ? ` (${perubahan.join(', ')})` : ' (diperbarui)');
  }

  return prefix || 'Perubahan akun tercatat';
}

const PAGE_SIZE = 10;

export function AccountManagementView() {
  const queryClient = useQueryClient();
  const { data: currentUser } = useSessionQuery();

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [logs, setLogs] = useState<UserActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [peranFilter, setPeranFilter] = useState<'SEMUA' | PeranType>('SEMUA');
  const [usersVisible, setUsersVisible] = useState(PAGE_SIZE);
  const [logsVisible, setLogsVisible] = useState(PAGE_SIZE);

  const [formModal, setFormModal] = useState<FormModalState>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Form fields
  const [nama, setNama] = useState('');
  const [username, setUsername] = useState('');
  const [peran, setPeran] = useState<PeranType>('OPERATOR');
  const [password, setPassword] = useState('');
  const [statusAktif, setStatusAktif] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setLogsError(null);
    const [userResult, logResult] = await Promise.allSettled([
      fetchUsers(),
      fetchUserLogs(),
    ]);
    if (userResult.status === 'fulfilled') {
      setUsers(userResult.value);
    } else {
      setError(
        userResult.reason instanceof Error
          ? userResult.reason.message
          : 'Gagal memuat daftar akun pengguna.',
      );
    }
    if (logResult.status === 'fulfilled') {
      setLogs(logResult.value);
    } else {
      setLogsError(
        logResult.reason instanceof Error
          ? logResult.reason.message
          : 'Gagal memuat riwayat perubahan akun.',
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!formModal && !deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFormModal(null);
        setDeleteTarget(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [formModal, deleteTarget]);

  useEffect(() => {
    setUsersVisible(PAGE_SIZE);
  }, [search, peranFilter]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (peranFilter !== 'SEMUA' && u.peran !== peranFilter) return false;
      if (q) {
        return (
          u.nama.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [users, search, peranFilter]);

  const summary = useMemo(() => {
    const aktif = users.filter((u) => u.status_aktif).length;
    const byRole: Record<PeranType, number> = {
      ADMIN: 0,
      OPERATOR: 0,
      PENGURUS: 0,
      PEMBINA: 0,
    };
    for (const u of users) {
      byRole[u.peran] = (byRole[u.peran] ?? 0) + 1;
    }
    return { total: users.length, aktif, nonaktif: users.length - aktif, byRole };
  }, [users]);

  // Jangan tampilkan angka 0 bila data belum atau gagal dimuat.
  const summaryUnknown = users.length === 0 && (loading || error !== null);

  const openCreateModal = () => {
    setNama('');
    setUsername('');
    setPeran('OPERATOR');
    setPassword('');
    setStatusAktif(true);
    setShowPassword(false);
    setModalError(null);
    setFormModal({ mode: 'create' });
  };

  const openEditModal = (u: ManagedUser) => {
    setNama(u.nama);
    setUsername(u.username);
    setPeran(u.peran);
    setPassword('');
    setStatusAktif(u.status_aktif);
    setShowPassword(false);
    setModalError(null);
    setFormModal({ mode: 'edit', user: u });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formModal) return;
    setModalError(null);

    const cleanNama = nama.trim();
    if (cleanNama.length < 2) {
      setModalError('Nama lengkap minimal 2 karakter.');
      return;
    }

    if (formModal.mode === 'create') {
      const cleanUsername = username.trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,50}$/.test(cleanUsername)) {
        setModalError(
          'Username minimal 3 karakter dan hanya boleh huruf kecil, angka, titik (.), garis bawah (_), atau tanda hubung (-).',
        );
        return;
      }
      if (password.trim().length < 6) {
        setModalError('Kata sandi minimal 6 karakter dan tidak boleh hanya berisi spasi.');
        return;
      }

      setSubmitting(true);
      try {
        const created = await createUserApi({
          nama: cleanNama,
          username: cleanUsername,
          password,
          peran,
          status_aktif: statusAktif,
        });
        setFormModal(null);
        setFeedback(
          `Akun ${created.nama} (@${created.username}) dengan peran ${PERAN_LABELS[created.peran]} berhasil ditambahkan.`,
        );
        await loadData();
      } catch (err) {
        setModalError(
          err instanceof Error ? err.message : 'Gagal menambahkan akun.',
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Edit mode
    if (password.length > 0 && password.trim().length < 6) {
      setModalError('Kata sandi baru minimal 6 karakter dan tidak boleh hanya berisi spasi.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await updateUserApi(formModal.user.id, {
        nama: cleanNama,
        peran,
        status_aktif: statusAktif,
        ...(password ? { password } : {}),
      });
      setFormModal(null);
      setFeedback(
        `Akun ${updated.nama} (@${updated.username}) berhasil diperbarui.`,
      );
      if (currentUser && updated.id === currentUser.id) {
        await queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
      }
      await loadData();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Gagal memperbarui akun.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setModalError(null);
    setSubmitting(true);
    try {
      await deleteUserApi(deleteTarget.id);
      const deletedName = deleteTarget.nama;
      const deletedUsername = deleteTarget.username;
      setDeleteTarget(null);
      setFeedback(
        `Akun ${deletedName} (@${deletedUsername}) berhasil dihapus dan dicatat ke riwayat.`,
      );
      await loadData();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Gagal menghapus akun.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isEditingSelf =
    formModal?.mode === 'edit' && currentUser?.id === formModal.user.id;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            Kelola Akun
          </h1>
          <p className="mt-1 text-base text-zinc-600">
            Tambah akun pengguna baru, ubah nama atau peran, atur status aktif,
            dan hapus akun pengguna.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#155E3E] px-5 text-sm font-semibold text-white transition hover:bg-[#104A31] sm:w-auto sm:text-base"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Tambah Akun
        </button>
      </div>

      {/* Ringkasan KPI */}
      <section
        aria-label="Ringkasan akun pengguna"
        className="grid grid-cols-2 gap-4 sm:grid-cols-4"
      >
        <div className="rounded-3xl bg-gradient-to-br from-[#0F5132] to-[#198754] p-5 text-white">
          <p className="text-sm font-medium text-emerald-100">Total Akun</p>
          <p className="mt-2 text-3xl font-bold tabular-nums">{summaryUnknown ? '–' : summary.total}</p>
          <p className="mt-1 text-xs text-emerald-100/90">
            {summary.aktif} aktif · {summary.nonaktif} nonaktif
          </p>
        </div>
        <div className="rounded-3xl border border-zinc-200/80 bg-white p-5">
          <p className="text-sm font-medium text-emerald-800">Admin</p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-zinc-900">
            {summaryUnknown ? '–' : summary.byRole.ADMIN}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Pengelola sistem</p>
        </div>
        <div className="rounded-3xl border border-zinc-200/80 bg-white p-5">
          <p className="text-sm font-medium text-sky-800">
            Operator &amp; Pengurus
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-zinc-900">
            {summaryUnknown
              ? '–'
              : summary.byRole.OPERATOR + summary.byRole.PENGURUS}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {summary.byRole.OPERATOR} operator · {summary.byRole.PENGURUS} pengurus
          </p>
        </div>
        <div className="rounded-3xl border border-zinc-200/80 bg-white p-5">
          <p className="text-sm font-medium text-purple-800">Pembina</p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-zinc-900">
            {summaryUnknown ? '–' : summary.byRole.PEMBINA}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Akses monitoring &amp; laporan</p>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-medium text-emerald-900 sm:text-base"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup pesan sukses"
            className="rounded-full p-1 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-base text-rose-900"
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center rounded-full border border-rose-300 bg-white px-5 text-sm font-semibold text-rose-800 transition hover:bg-rose-100"
          >
            Coba lagi
          </button>
        </div>
      )}

      {/* Filter Peran & Pencarian */}
      <section className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Filter peran akun"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
        >
          {(
            [
              { key: 'SEMUA', label: 'Semua' },
              ...PERAN.map((p) => ({ key: p, label: PERAN_LABELS[p] })),
            ] as const
          ).map((tab) => {
            const active = peranFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPeranFilter(tab.key)}
                className={`inline-flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap transition sm:text-base ${
                  active
                    ? 'bg-[#155E3E] text-white'
                    : 'border border-zinc-200 bg-white text-zinc-700 hover:border-emerald-200 hover:text-emerald-800'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-80">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau username..."
            aria-label="Cari nama atau username"
            className="min-h-[44px] w-full rounded-full border border-zinc-200 bg-white pl-10 pr-4 text-base text-zinc-900 placeholder:text-zinc-500 focus:border-emerald-600 focus:outline-none"
          />
        </div>
      </section>

      {/* Daftar Akun */}
      <section
        aria-label="Daftar akun pengguna"
        className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white"
      >
        {loading ? (
          <p className="p-10 text-center text-base text-zinc-500">
            Memuat daftar akun...
          </p>
        ) : error && users.length === 0 ? (
          <p className="p-10 text-center text-base text-zinc-600">
            Daftar akun belum bisa dimuat.
          </p>
        ) : filteredUsers.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-base text-zinc-600">
              Tidak ada akun yang cocok dengan filter saat ini.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <ul className="divide-y divide-zinc-100 lg:hidden">
              {filteredUsers.slice(0, usersVisible).map((u) => {
                const isSelf = currentUser?.id === u.id;
                return (
                  <li key={u.id} className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#155E3E] text-sm font-bold text-white">
                          {getInitials(u.nama)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-base font-semibold text-zinc-900">
                              {u.nama}
                            </p>
                            {isSelf && (
                              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-700">
                                Anda
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-sm text-zinc-500">
                            @{u.username}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          u.status_aktif
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-zinc-200 bg-zinc-100 text-zinc-600'
                        }`}
                      >
                        {u.status_aktif ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${PERAN_BADGE_STYLES[u.peran]}`}
                      >
                        <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                        {PERAN_LABELS[u.peran]}
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 text-sm font-semibold text-zinc-900 hover:bg-zinc-50"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => {
                              setModalError(null);
                              setDeleteTarget(u);
                            }}
                            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3.5 text-sm font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-base">
                <thead className="border-b border-zinc-200/80 bg-[#F7FAF8] text-xs uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-6 py-4 font-semibold">Pengguna</th>
                    <th className="px-4 py-4 font-semibold">Username</th>
                    <th className="px-4 py-4 font-semibold">Peran</th>
                    <th className="px-4 py-4 font-semibold">Status</th>
                    <th className="px-6 py-4 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredUsers.slice(0, usersVisible).map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    return (
                      <tr
                        key={u.id}
                        className="transition hover:bg-emerald-50/35"
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#155E3E] text-xs font-bold text-white">
                              {getInitials(u.nama)}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-zinc-900">
                                {u.nama}
                              </span>
                              {isSelf && (
                                <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700">
                                  Anda
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 font-mono text-sm text-zinc-600">
                          @{u.username}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${PERAN_BADGE_STYLES[u.peran]}`}
                          >
                            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                            {PERAN_LABELS[u.peran]}
                          </span>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${
                              u.status_aktif
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-zinc-200 bg-zinc-100 text-zinc-600'
                            }`}
                          >
                            {u.status_aktif ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              title={
                                isSelf
                                  ? 'Akun yang sedang digunakan tidak dapat dihapus'
                                  : `Hapus akun ${u.nama}`
                              }
                              onClick={() => {
                                setModalError(null);
                                setDeleteTarget(u);
                              }}
                              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ShowMoreControl
              shownCount={Math.min(usersVisible, filteredUsers.length)}
              totalCount={filteredUsers.length}
              pageSize={PAGE_SIZE}
              itemLabel="akun"
              onShowMore={() => setUsersVisible((prev) => prev + PAGE_SIZE)}
              onShowLess={() => setUsersVisible(PAGE_SIZE)}
            />
          </>
        )}
      </section>

      {/* Riwayat Perubahan Akun */}
      <section
        aria-labelledby="heading-riwayat-akun"
        className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white"
      >
        <div className="border-b border-zinc-200/80 px-5 py-4 sm:px-6 sm:py-5">
          <h2 id="heading-riwayat-akun" className="text-lg font-bold text-zinc-900">
            Riwayat Perubahan Akun
            {(logs.length > 0 || (!loading && !logsError)) && ` (${logs.length})`}
          </h2>
          <p className="mt-0.5 text-sm text-zinc-500">
            Setiap penambahan, perubahan nama/peran, dan penghapusan akun
            tercatat otomatis.
          </p>
        </div>

        {logsError && (
          <div role="alert" className="bg-rose-50 px-5 py-3 text-sm text-rose-900 sm:px-6">
            Riwayat gagal dimuat: {logsError}
            <button
              type="button"
              onClick={() => void loadData()}
              className="ml-3 cursor-pointer font-semibold underline"
            >
              Coba lagi
            </button>
          </div>
        )}

        {logs.length === 0 && loading ? (
          <p className="p-8 text-center text-base text-zinc-500">
            Memuat riwayat...
          </p>
        ) : logs.length === 0 && logsError ? null : logs.length === 0 ? (
          <p className="p-8 text-center text-base text-zinc-500">
            Belum ada riwayat perubahan akun.
          </p>
        ) : (
          <>
            <ul className="divide-y divide-zinc-100 lg:hidden">
              {logs.slice(0, logsVisible).map((row) => (
                <li key={row.id} className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        row.aksi === 'HAPUS_PENGGUNA'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {labelAksiUser(row.aksi)}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-zinc-500">
                      {formatWaktuLog(row.waktu)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-zinc-900">
                    {ringkasanLogUser(row)}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Oleh {row.nama_pengguna}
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
                    <th className="w-[210px] px-4 py-4 font-semibold whitespace-nowrap">
                      Aksi
                    </th>
                    <th className="px-4 py-4 font-semibold">Rincian</th>
                    <th className="w-[180px] px-6 py-4 font-semibold whitespace-nowrap">
                      Oleh
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {logs.slice(0, logsVisible).map((row) => (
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
                            row.aksi === 'HAPUS_PENGGUNA'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          {labelAksiUser(row.aksi)}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-sm text-zinc-800">
                        {ringkasanLogUser(row)}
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
              shownCount={Math.min(logsVisible, logs.length)}
              totalCount={logs.length}
              pageSize={PAGE_SIZE}
              itemLabel="riwayat perubahan akun"
              onShowMore={() => setLogsVisible((prev) => prev + PAGE_SIZE)}
              onShowLess={() => setLogsVisible(PAGE_SIZE)}
            />
          </>
        )}
      </section>

      {/* Modal Tambah / Edit Akun */}
      {formModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-user-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setFormModal(null);
          }}
        >
          <div className="w-full max-w-lg rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-zinc-200/80 pb-4">
              <h2 id="modal-user-title" className="text-lg font-bold text-zinc-900">
                {formModal.mode === 'create'
                  ? 'Tambah Akun Pengguna'
                  : `Edit Akun — @${formModal.user.username}`}
              </h2>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setFormModal(null)}
                aria-label="Tutup dialog"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
              >
                {modalError}
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="user-nama"
                  className="mb-1.5 block text-sm font-semibold text-zinc-900"
                >
                  Nama lengkap
                </label>
                <input
                  id="user-nama"
                  type="text"
                  required
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Contoh: Siti Aminah"
                  className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="user-username"
                  className="mb-1.5 block text-sm font-semibold text-zinc-900"
                >
                  Username (untuk login)
                </label>
                <input
                  id="user-username"
                  type="text"
                  required
                  disabled={formModal.mode === 'edit'}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Contoh: siti.operator"
                  className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 font-mono text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none disabled:bg-zinc-100 disabled:text-zinc-500 sm:text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="user-peran"
                  className="mb-1.5 block text-sm font-semibold text-zinc-900"
                >
                  Peran (Role)
                </label>
                <select
                  id="user-peran"
                  value={peran}
                  disabled={Boolean(isEditingSelf)}
                  onChange={(e) => setPeran(e.target.value as PeranType)}
                  className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none disabled:bg-zinc-100 disabled:text-zinc-500 sm:text-base"
                >
                  {PERAN.map((p) => (
                    <option key={p} value={p}>
                      {PERAN_LABELS[p]}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-xs text-zinc-500">
                  {PERAN_DESCRIPTIONS[peran]}
                </p>
              </div>

              <div>
                <label
                  htmlFor="user-password"
                  className="mb-1.5 block text-sm font-semibold text-zinc-900"
                >
                  {formModal.mode === 'create'
                    ? 'Kata sandi'
                    : 'Kata sandi baru (opsional)'}
                </label>
                <div className="relative">
                  <input
                    id="user-password"
                    type={showPassword ? 'text' : 'password'}
                    required={formModal.mode === 'create'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      formModal.mode === 'create'
                        ? 'Minimal 6 karakter'
                        : 'Kosongkan jika tidak diubah'
                    }
                    className="min-h-[44px] w-full rounded-2xl border border-zinc-200 bg-white pl-4 pr-11 text-sm text-zinc-900 focus:border-[#155E3E] focus:outline-none sm:text-base"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'
                    }
                    className="absolute right-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {formModal.mode === 'edit' && (
                <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-zinc-200 bg-[#F7FAF8] px-4 py-3">
                  <input
                    type="checkbox"
                    checked={statusAktif}
                    disabled={Boolean(isEditingSelf)}
                    onChange={(e) => setStatusAktif(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#155E3E]"
                  />
                  <span className="text-sm font-medium text-zinc-900">
                    Akun aktif (dapat login ke aplikasi)
                  </span>
                </label>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setFormModal(null)}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#155E3E] px-6 text-sm font-semibold text-white transition hover:bg-[#104A31] disabled:opacity-50"
                >
                  {submitting
                    ? 'Menyimpan...'
                    : formModal.mode === 'create'
                      ? 'Simpan Akun'
                      : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Akun (Soft Delete) */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-delete-user-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setDeleteTarget(null);
          }}
        >
          <div className="w-full max-w-md rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xl">
            <h2
              id="modal-delete-user-title"
              className="text-lg font-bold text-zinc-900"
            >
              Hapus akun {deleteTarget.nama}?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600">
              Akun <strong className="font-mono">@{deleteTarget.username}</strong>{' '}
              ({PERAN_LABELS[deleteTarget.peran]}) akan dihapus dari daftar
              aktif. Riwayat transaksi yang pernah dicatat oleh akun ini tetap
              tersimpan.
            </p>

            {modalError && (
              <div
                role="alert"
                className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
              >
                {modalError}
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setDeleteTarget(null)}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-rose-600 px-6 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
              >
                {submitting ? 'Menghapus...' : 'Ya, Hapus Akun'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
