'use client';

import { useEffect, useState } from 'react';
import {
  Calendar,
  Package,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  formatDateId,
  formatDateSlash,
  formatNumberId,
  formatSignedNumberId,
} from '../rules';
import type {
  BahanSummaryRow,
  PemakaianBahanBatch,
  PenyesuaianStok,
} from '../types';

interface DetailBahanModalProps {
  open: boolean;
  material: BahanSummaryRow | null;
  pemakaianList: PemakaianBahanBatch[];
  penyesuaianList: PenyesuaianStok[];
  canAddStock: boolean;
  canAdjust: boolean;
  onClose: () => void;
  onOpenHitungUlang: (kodeBahan: string) => void;
  onOpenStokMasuk: (kodeBahan: string) => void;
}

type HistoryTab = 'fefo' | 'pemakaian' | 'penyesuaian';

export function DetailBahanModal({
  open,
  material,
  pemakaianList,
  penyesuaianList,
  canAddStock,
  canAdjust,
  onClose,
  onOpenHitungUlang,
  onOpenStokMasuk,
}: DetailBahanModalProps) {
  const [historyTab, setHistoryTab] = useState<HistoryTab>('fefo');

  useEffect(() => {
    if (!open) return;
    setHistoryTab('fefo');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !material) return null;

  const materialPemakaian = pemakaianList
    .filter((p) => p.kode_material === material.kode_bahan)
    .sort((a, b) => b.tanggal_produksi.localeCompare(a.tanggal_produksi));

  const materialPenyesuaian = penyesuaianList
    .filter((s) => s.kode_item === material.kode_bahan)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const expiryBadgeClasses =
    material.expiry_status === 'kedaluwarsa'
      ? 'border-[#BA1A1A]/30 bg-[#FFDAD6] text-[#93000A]'
      : material.expiry_status === 'mendekati'
        ? 'border-[#B45309]/30 bg-[#FEF3C7] text-[#92400E]'
        : 'border-[#E2E6E3] bg-[#F3F4F0] text-[#4F5B54]';

  const expiryLabel = material.nearest_expiry
    ? material.nearest_expiry_days !== null && material.nearest_expiry_days <= 0
      ? `Kedaluwarsa: ${formatDateId(material.nearest_expiry)} (lewat ${Math.abs(material.nearest_expiry_days)} hari)`
      : material.nearest_expiry_days !== null &&
          material.nearest_expiry_days <= 30
        ? `Kadaluarsa: ${formatDateId(material.nearest_expiry)} (${material.nearest_expiry_days} hari lagi)`
        : `Kadaluarsa: ${formatDateId(material.nearest_expiry)}`
    : 'Kadaluarsa: Tidak tercatat';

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
        aria-labelledby="modal-detail-bahan-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl"
      >
        {/* Header Modal */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E6E3] px-6 py-5">
          <div className="flex flex-col items-start gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2
                id="modal-detail-bahan-title"
                className="jj-headline text-[20px] font-bold leading-[28px] tracking-[-0.2px] text-[#191C1A]"
              >
                Detail Bahan Baku
              </h2>

              {material.status === 'Aman' && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#E6F4EA] px-3 py-1 text-[12px] font-semibold text-[#1E6B43]"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#1E6B43]"
                    aria-hidden="true"
                  />
                  Aman
                </span>
              )}
              {material.status === 'Stok menipis' && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FEF3C7] px-3 py-1 text-[12px] font-semibold text-[#92400E]"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#B45309]"
                    aria-hidden="true"
                  />
                  Stok menipis
                </span>
              )}
              {material.status === 'Habis' && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FFDAD6] px-3 py-1 text-[12px] font-semibold text-[#93000A]"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#BA1A1A]"
                    aria-hidden="true"
                  />
                  Habis
                </span>
              )}
            </div>

            <p className="text-[14px] text-[#4F5B54]">
              {material.kode_bahan} · {material.nama_bahan} ({material.satuan}) ·
              Stok min {formatNumberId(material.stok_minimum)} {material.satuan}
            </p>

            {/* Status Kedaluwarsa: Natural (>30 hari), Kuning (<=30 hari), Merah (<=0 hari) */}
            <span
              id="expiry-badge"
              role="status"
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[13px] font-medium ${expiryBadgeClasses}`}
            >
              <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{expiryLabel}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#E2E6E3] bg-white text-[#191C1A] transition-colors hover:bg-[#F3F4F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Isi Detail Modal */}
        <div className="flex flex-col gap-6 overflow-y-auto p-6">
          {/* Ringkasan Stok dari Tabel */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="flex flex-col gap-1 rounded-[10px] border border-[#E2E6E3] bg-[#F3F4F0] p-3.5">
              <span className="text-[12px] font-semibold text-[#4F5B54]">
                Masuk
              </span>
              <span className="jj-headline text-[16px] font-semibold tabular-nums text-[#191C1A]">
                {formatNumberId(material.total_masuk)} {material.satuan}
              </span>
            </div>
            <div className="flex flex-col gap-1 rounded-[10px] border border-[#E2E6E3] bg-[#F3F4F0] p-3.5">
              <span className="text-[12px] font-semibold text-[#4F5B54]">
                Terpakai
              </span>
              <span className="jj-headline text-[16px] font-semibold tabular-nums text-[#191C1A]">
                {formatNumberId(material.total_terpakai)} {material.satuan}
              </span>
            </div>
            <div className="flex flex-col gap-1 rounded-[10px] border border-[#E2E6E3] bg-[#F3F4F0] p-3.5">
              <span className="text-[12px] font-semibold text-[#4F5B54]">
                Rusak
              </span>
              <span className="jj-headline text-[16px] font-semibold tabular-nums text-[#191C1A]">
                {formatNumberId(material.total_rusak)} {material.satuan}
              </span>
            </div>
            <div className="flex flex-col gap-1 rounded-[10px] border border-[#E2E6E3] bg-[#D5ECD9]/45 p-3.5">
              <span className="text-[12px] font-semibold text-[#164A35]">
                Sisa Stok
              </span>
              <span className="jj-headline text-[16px] font-semibold tabular-nums text-[#164A35]">
                {formatNumberId(material.sisa)} {material.satuan}
              </span>
            </div>
          </div>

          {/* Bagian: Data Inputan Stok Masuk Terakhir */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Package className="h-[18px] w-[18px] text-[#164A35]" aria-hidden="true" />
              <h3 className="jj-headline text-[16px] font-semibold text-[#191C1A]">
                Informasi Stok Masuk Terakhir
              </h3>
            </div>

            {material.last_masuk ? (
              <div className="grid grid-cols-1 gap-x-6 gap-y-3.5 rounded-[10px] border border-[#E2E6E3] bg-white p-4 sm:grid-cols-2">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[12px] font-semibold text-[#4F5B54]">
                    Tanggal pencatatan
                  </span>
                  <span className="text-[14px] tabular-nums text-[#191C1A]">
                    {formatDateSlash(material.last_masuk.tanggal)}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[12px] font-semibold text-[#4F5B54]">
                    Jumlah masuk terakhir
                  </span>
                  <span className="text-[14px] tabular-nums text-[#191C1A]">
                    {formatNumberId(material.last_masuk.jumlah)} {material.satuan}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[12px] font-semibold text-[#4F5B54]">
                    Sumber
                  </span>
                  <span className="text-[14px] text-[#191C1A]">
                    {material.last_masuk.sumber}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[12px] font-semibold text-[#4F5B54]">
                    Nomor lot / rak
                  </span>
                  <span className="text-[14px] text-[#191C1A]">
                    {material.last_masuk.no_lot || '—'}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[12px] font-semibold text-[#4F5B54]">
                    Tanggal sangrai / penepungan
                  </span>
                  <span className="text-[14px] tabular-nums text-[#191C1A]">
                    {formatDateSlash(material.last_masuk.tgl_sangrai)}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[12px] font-semibold text-[#4F5B54]">
                    Tanggal kedaluwarsa lot ini
                  </span>
                  <span className="text-[14px] tabular-nums text-[#191C1A]">
                    {formatDateSlash(material.last_masuk.tgl_kedaluwarsa)}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5 border-t border-[#E2E6E3] pt-2 sm:col-span-2">
                  <span className="text-[12px] font-semibold text-[#4F5B54]">
                    Catatan
                  </span>
                  <span className="text-[14px] text-[#191C1A]">
                    {material.last_masuk.catatan || 'Tidak ada catatan tambahan.'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-[10px] border border-[#E2E6E3] bg-[#F3F4F0] p-4 text-[13px] text-[#4F5B54]">
                Belum ada pencatatan stok masuk untuk bahan ini.
              </div>
            )}
          </div>

          {/* Bagian: Data Penyesuaian & Hitung Ulang */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal
                  className="h-[18px] w-[18px] text-[#164A35]"
                  aria-hidden="true"
                />
                <h3 className="jj-headline text-[16px] font-semibold text-[#191C1A]">
                  Penyesuaian &amp; Hitung Ulang Terakhir
                </h3>
              </div>
              {material.total_penyesuaian !== 0 && (
                <span className="text-[12px] font-semibold tabular-nums text-[#4F5B54]">
                  Total selisih:{' '}
                  {formatSignedNumberId(
                    material.total_penyesuaian,
                    material.satuan,
                  )}
                </span>
              )}
            </div>

            {material.last_penyesuaian ? (
              <div className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-[10px] border border-[#E2E6E3] bg-[#F3F4F0] p-4 sm:grid-cols-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[12px] font-semibold text-[#4F5B54]">
                    Tanggal pencatatan
                  </span>
                  <span className="text-[14px] tabular-nums text-[#191C1A]">
                    {formatDateSlash(material.last_penyesuaian.tanggal)}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[12px] font-semibold text-[#4F5B54]">
                    Selisih (+/−)
                  </span>
                  <span className="text-[14px] font-semibold tabular-nums text-[#191C1A]">
                    {formatSignedNumberId(
                      material.last_penyesuaian.selisih,
                      material.satuan,
                    )}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[12px] font-semibold text-[#4F5B54]">
                    Alasan penyesuaian
                  </span>
                  <span className="text-[14px] text-[#191C1A]">
                    {material.last_penyesuaian.alasan}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-[10px] border border-[#E2E6E3] bg-[#F3F4F0] p-4 text-[13px] text-[#4F5B54]">
                Belum ada riwayat penyesuaian stok untuk bahan ini.
              </div>
            )}
          </div>

          {/* Bagian Ketertelusuran: FEFO Lot, Pemakaian Batch, Riwayat Opname */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#191C1A]">
                Kartu Stok &amp; Ketertelusuran (FEFO)
              </span>
              <div className="inline-flex flex-wrap gap-1.5" role="tablist">
                {(
                  [
                    { key: 'fefo', label: `Lot Masuk (${material.fefo_lots.length})` },
                    {
                      key: 'pemakaian',
                      label: `Pemakaian Batch (${materialPemakaian.length})`,
                    },
                    {
                      key: 'penyesuaian',
                      label: `Opname (${materialPenyesuaian.length})`,
                    },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={historyTab === t.key}
                    onClick={() => setHistoryTab(t.key)}
                    className={`rounded-full border px-3 py-1 text-[12px] font-medium transition-colors ${
                      historyTab === t.key
                        ? 'border-[#164A35] bg-[#164A35] text-white'
                        : 'border-[#E2E6E3] bg-white text-[#4F5B54] hover:bg-[#F3F4F0]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {historyTab === 'fefo' && (
              <div className="overflow-x-auto rounded-[10px] border border-[#E2E6E3]">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#E2E6E3] bg-[#F3F4F0] text-[#4F5B54]">
                      <th className="px-3 py-2 font-medium">Lot / Sumber</th>
                      <th className="px-3 py-2 font-medium">Masuk</th>
                      <th className="px-3 py-2 font-medium">Perkiraan Sisa</th>
                      <th className="px-3 py-2 font-medium">Kedaluwarsa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E6E3] bg-white">
                    {material.fefo_lots.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-4 text-center text-[#4F5B54]"
                        >
                          Belum ada lot masuk.
                        </td>
                      </tr>
                    ) : (
                      material.fefo_lots.map((lot) => (
                        <tr key={lot.id_masuk}>
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-[#191C1A]">
                              {lot.no_lot || `Penerimaan #${lot.id_masuk}`}
                            </div>
                            <div className="text-[12px] text-[#4F5B54]">
                              {lot.sumber} · {formatDateId(lot.tanggal_masuk)}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-[#191C1A]">
                            {formatNumberId(lot.jumlah_awal)} {material.satuan}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-semibold tabular-nums text-[#191C1A]">
                            {formatNumberId(lot.perkiraan_sisa)} {material.satuan}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">
                            {lot.tgl_kedaluwarsa ? (
                              <span
                                className={
                                  lot.expiry_status === 'kedaluwarsa' &&
                                  lot.perkiraan_sisa > 0
                                    ? 'font-semibold text-[#BA1A1A]'
                                    : lot.expiry_status === 'mendekati' &&
                                        lot.perkiraan_sisa > 0
                                      ? 'font-semibold text-[#B45309]'
                                      : 'text-[#4F5B54]'
                                }
                              >
                                {formatDateId(lot.tgl_kedaluwarsa)}
                              </span>
                            ) : (
                              <span className="text-[#717973]">—</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {historyTab === 'pemakaian' && (
              <div className="overflow-x-auto rounded-[10px] border border-[#E2E6E3]">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#E2E6E3] bg-[#F3F4F0] text-[#4F5B54]">
                      <th className="px-3 py-2 font-medium">Kode Batch</th>
                      <th className="px-3 py-2 font-medium">Tanggal</th>
                      <th className="px-3 py-2 font-medium">Terpakai</th>
                      <th className="px-3 py-2 font-medium">Rusak</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E6E3] bg-white">
                    {materialPemakaian.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-4 text-center text-[#4F5B54]"
                        >
                          Belum ada pemakaian pada batch produksi.
                        </td>
                      </tr>
                    ) : (
                      materialPemakaian.map((p) => (
                        <tr key={p.id}>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-[#191C1A]">
                              {p.kode_batch}
                            </div>
                            <div className="text-[12px] text-[#4F5B54]">
                              {p.nama_produk}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-[#4F5B54]">
                            {formatDateId(p.tanggal_produksi)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-[#191C1A]">
                            {formatNumberId(p.jumlah_terpakai)} {material.satuan}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-[#4F5B54]">
                            {formatNumberId(p.jumlah_rusak)} {material.satuan}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {historyTab === 'penyesuaian' && (
              <div className="overflow-x-auto rounded-[10px] border border-[#E2E6E3]">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#E2E6E3] bg-[#F3F4F0] text-[#4F5B54]">
                      <th className="px-3 py-2 font-medium">Tanggal</th>
                      <th className="px-3 py-2 font-medium">Selisih</th>
                      <th className="px-3 py-2 font-medium">Alasan</th>
                      <th className="px-3 py-2 font-medium">Pencatat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E6E3] bg-white">
                    {materialPenyesuaian.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-4 text-center text-[#4F5B54]"
                        >
                          Belum ada riwayat penyesuaian stok.
                        </td>
                      </tr>
                    ) : (
                      materialPenyesuaian.map((adj) => (
                        <tr key={adj.id}>
                          <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-[#4F5B54]">
                            {formatDateId(adj.tanggal)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-semibold tabular-nums text-[#191C1A]">
                            {formatSignedNumberId(adj.selisih, material.satuan)}
                          </td>
                          <td className="px-3 py-2.5 text-[#191C1A]">
                            {adj.alasan}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-[#4F5B54]">
                            {adj.nama_pencatat || `#${adj.dicatat_oleh}`}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Tombol Aksi Modal */}
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E2E6E3] bg-white px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] border border-[#E2E6E3] bg-white px-5 py-2 text-[14px] font-semibold text-[#191C1A] transition-colors hover:bg-[#F3F4F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35]"
          >
            Tutup
          </button>

          {canAdjust && (
            <button
              type="button"
              onClick={() => onOpenHitungUlang(material.kode_bahan)}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2 text-[14px] font-semibold text-[#191C1A] transition-colors hover:bg-[#F3F4F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35]"
            >
              <SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
              <span>Hitung Ulang</span>
            </button>
          )}

          {canAddStock && (
            <button
              type="button"
              onClick={() => onOpenStokMasuk(material.kode_bahan)}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] bg-[#164A35] px-5 py-2 text-[14px] font-semibold text-white transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35]"
            >
              <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
              <span>Stok Masuk</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
