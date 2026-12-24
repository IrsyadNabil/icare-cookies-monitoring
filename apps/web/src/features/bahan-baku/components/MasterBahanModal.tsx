'use client';

import { useEffect, useState } from 'react';
import { Pencil, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { formatNumberId, parseLocaleNumber } from '../rules';
import type { MasterBahan } from '../types';

interface MasterBahanModalProps {
  open: boolean;
  masterBahan: MasterBahan[];
  canManage: boolean;
  onClose: () => void;
  onSaveMaster: (
    item: MasterBahan,
    isEdit: boolean,
  ) => Promise<string | null> | string | null;
  onDeleteMaster: (kodeBahan: string) => Promise<string | null>;
}

export function MasterBahanModal({
  open,
  masterBahan,
  canManage,
  onClose,
  onSaveMaster,
  onDeleteMaster,
}: MasterBahanModalProps) {
  const [editingKode, setEditingKode] = useState<string | null>(null);
  const [kode, setKode] = useState('');
  const [nama, setNama] = useState('');
  const [satuan, setSatuan] = useState('kg');
  const [stokMinStr, setStokMinStr] = useState('5');
  const [error, setError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletingKode, setDeletingKode] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setEditingKode(null);
    setKode('');
    setNama('');
    setSatuan('kg');
    setStokMinStr('5');
    setError(null);
    setDeleteError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const startEdit = (item: MasterBahan) => {
    setEditingKode(item.kode_bahan);
    setKode(item.kode_bahan);
    setNama(item.nama_bahan);
    setSatuan(item.satuan);
    setStokMinStr(String(item.stok_minimum));
    setError(null);
  };

  const resetForm = () => {
    setEditingKode(null);
    setKode('');
    setNama('');
    setSatuan('kg');
    setStokMinStr('5');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!canManage) {
      setError('Hanya Admin yang dapat mengubah master bahan baku.');
      return;
    }

    const cleanKode = kode.trim().toUpperCase();
    const cleanNama = nama.trim();
    const cleanSatuan = satuan.trim() || 'kg';
    const parsedMin = parseLocaleNumber(stokMinStr);

    if (!cleanKode || !cleanNama) {
      setError('Kode bahan dan nama bahan wajib diisi.');
      return;
    }
    if (!Number.isFinite(parsedMin) || parsedMin < 0) {
      setError('Stok minimum harus angka 0 atau lebih.');
      return;
    }

    const err = await onSaveMaster(
      {
        kode_bahan: cleanKode,
        nama_bahan: cleanNama,
        satuan: cleanSatuan,
        stok_minimum: Math.round(parsedMin * 100) / 100,
      },
      Boolean(editingKode),
    );

    if (err) {
      setError(err);
      return;
    }
    resetForm();
  };

  const handleDelete = async (item: MasterBahan) => {
    if (
      !window.confirm(
        `Hapus master bahan ${item.kode_bahan}? Penghapusan akan ditolak jika masih ada riwayat stok atau pemakaian.`,
      )
    ) {
      return;
    }
    setDeleteError(null);
    setDeletingKode(item.kode_bahan);
    try {
      const deleteMessage = await onDeleteMaster(item.kode_bahan);
      if (deleteMessage) setDeleteError(deleteMessage);
    } finally {
      setDeletingKode(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#191C1A]/50 p-4 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-master-bahan-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E6E3] px-6 py-5">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal
              className="h-5 w-5 text-[#164A35]"
              aria-hidden="true"
            />
            <div>
              <h2
                id="modal-master-bahan-title"
                className="jj-headline text-[20px] font-bold leading-[28px] text-[#191C1A]"
              >
                Master Bahan Baku
              </h2>
              <p className="text-[13px] text-[#4F5B54]">
                Input daftar bahan baku, satuan baku, dan batas stok minimum.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E6E3] bg-white text-[#191C1A] hover:bg-[#F3F4F0]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-5 overflow-y-auto p-6">
          {!canManage && (
            <div className="rounded-[10px] border border-[#E2E6E3] bg-[#F3F4F0] px-4 py-3 text-[13px] text-[#4F5B54]">
              Mode lihat saja. Untuk menambah atau mengubah master bahan baku, pilih peran{' '}
              <strong>Admin</strong> melalui tombol <strong>Lihat Login</strong>.
            </div>
          )}

          {deleteError && (
            <p role="alert" className="rounded-[10px] border border-[#BA1A1A]/30 bg-[#FFDAD6] px-4 py-3 text-[13px] text-[#93000A]">
              {deleteError}
            </p>
          )}

          {/* Tabel Master Bahan */}
          <div className="overflow-x-auto rounded-[10px] border border-[#E2E6E3]">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E2E6E3] bg-[#F3F4F0] text-[#4F5B54]">
                  <th className="px-4 py-2.5 font-medium">Kode</th>
                  <th className="px-4 py-2.5 font-medium">Nama Bahan</th>
                  <th className="px-4 py-2.5 font-medium">Satuan</th>
                  <th className="px-4 py-2.5 font-medium">Stok Minimum</th>
                  {canManage && (
                    <th className="px-4 py-2.5 text-right font-medium">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E3] bg-white">
                {masterBahan.map((m) => (
                  <tr key={m.kode_bahan}>
                    <td className="px-4 py-2.5 font-semibold text-[#191C1A]">
                      {m.kode_bahan}
                    </td>
                    <td className="px-4 py-2.5 text-[#191C1A]">
                      {m.nama_bahan}
                    </td>
                    <td className="px-4 py-2.5 text-[#4F5B54]">{m.satuan}</td>
                    <td className="px-4 py-2.5 tabular-nums text-[#191C1A]">
                      {formatNumberId(m.stok_minimum)} {m.satuan}
                    </td>
                    {canManage && (
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            onClick={() => startEdit(m)}
                            className="inline-flex items-center gap-1 rounded-[6px] border border-[#E2E6E3] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#191C1A] hover:bg-[#F3F4F0]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={deletingKode === m.kode_bahan}
                            onClick={() => void handleDelete(m)}
                            className="inline-flex items-center gap-1 rounded-[6px] border border-red-200 bg-white px-2.5 py-1 text-[12px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {canManage && (
            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-4 rounded-xl border border-[#E2E6E3] bg-[#F3F4F0] p-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[14px] font-semibold text-[#191C1A]">
                  {editingKode
                    ? `Ubah Master (${editingKode})`
                    : 'Tambah Bahan Baku Baru'}
                </h3>
                {editingKode && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-[12px] font-semibold text-[#164A35] underline"
                  >
                    Batal edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="master-kode"
                    className="text-[12px] font-semibold text-[#191C1A]"
                  >
                    Kode
                  </label>
                  <input
                    id="master-kode"
                    type="text"
                    value={kode}
                    disabled={Boolean(editingKode)}
                    onChange={(e) => setKode(e.target.value)}
                    placeholder="BHN-06"
                    className="rounded-[8px] border border-[#E2E6E3] bg-white px-3 py-2 text-[13px] text-[#191C1A] disabled:bg-[#EDEEEB]"
                  />
                </div>

                <div className="flex flex-col gap-1 sm:col-span-2">
                  <label
                    htmlFor="master-nama"
                    className="text-[12px] font-semibold text-[#191C1A]"
                  >
                    Nama bahan
                  </label>
                  <input
                    id="master-nama"
                    type="text"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Contoh: Susu bubuk"
                    className="rounded-[8px] border border-[#E2E6E3] bg-white px-3 py-2 text-[13px] text-[#191C1A]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="master-satuan"
                      className="text-[12px] font-semibold text-[#191C1A]"
                    >
                      Satuan
                    </label>
                    <input
                      id="master-satuan"
                      type="text"
                      value={satuan}
                      onChange={(e) => setSatuan(e.target.value)}
                      className="rounded-[8px] border border-[#E2E6E3] bg-white px-3 py-2 text-[13px] text-[#191C1A]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="master-min"
                      className="text-[12px] font-semibold text-[#191C1A]"
                    >
                      Min
                    </label>
                    <input
                      id="master-min"
                      type="text"
                      inputMode="decimal"
                      value={stokMinStr}
                      onChange={(e) => setStokMinStr(e.target.value)}
                      className="rounded-[8px] border border-[#E2E6E3] bg-white px-3 py-2 text-[13px] tabular-nums text-[#191C1A]"
                    />
                  </div>
                </div>
              </div>

              {error && (
                <p role="alert" className="text-[13px] font-medium text-[#93000A]">
                  {error}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[8px] bg-[#164A35] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-95"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{editingKode ? 'Simpan Perubahan' : 'Tambah Bahan'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="flex justify-end border-t border-[#E2E6E3] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[#E2E6E3] bg-white px-5 text-[14px] font-semibold text-[#191C1A] hover:bg-[#F3F4F0]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
