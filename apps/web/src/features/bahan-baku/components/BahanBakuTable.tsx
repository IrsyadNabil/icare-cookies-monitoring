'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { formatDateId, formatNumberId } from '../rules';
import type { BahanSummaryRow } from '../types';

export type FilterTab = 'semua' | 'menipis' | 'habis';

interface BahanBakuTableProps {
  rows: BahanSummaryRow[];
  canAddStock: boolean;
  canAdjust: boolean;
  onOpenStokMasuk: (kodeBahan: string) => void;
  onOpenHitungUlang: (kodeBahan: string) => void;
  onOpenDetail: (kodeBahan: string) => void;
}

export function BahanBakuTable({
  rows,
  canAddStock,
  canAdjust,
  onOpenStokMasuk,
  onOpenHitungUlang,
  onOpenDetail,
}: BahanBakuTableProps) {
  const [activeFilter, setActiveFilter] = useState<FilterTab>('semua');
  const [searchQuery, setSearchQuery] = useState('');

  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    isDragging: boolean;
    startX: number;
    startScrollLeft: number;
  }>({
    isDragging: false,
    startX: 0,
    startScrollLeft: 0,
  });

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesSearch =
        q === '' ||
        row.nama_bahan.toLowerCase().includes(q) ||
        row.kode_bahan.toLowerCase().includes(q);
      if (!matchesSearch) return false;

      if (activeFilter === 'menipis') return row.status === 'Stok menipis';
      if (activeFilter === 'habis') return row.status === 'Habis';
      return true;
    });
  }, [rows, activeFilter, searchQuery]);

  const counts = useMemo(() => {
    return {
      semua: rows.length,
      menipis: rows.filter((r) => r.status === 'Stok menipis').length,
      habis: rows.filter((r) => r.status === 'Habis').length,
    };
  }, [rows]);

  const updateScrollbar = useCallback(() => {
    const scrollBox = scrollBoxRef.current;
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!scrollBox || !track || !thumb) return;

    const scrollW = scrollBox.scrollWidth;
    const clientW = scrollBox.clientWidth;
    const trackInnerW = track.clientWidth - 24;
    if (trackInnerW <= 0) return;

    if (scrollW <= clientW) {
      thumb.style.width = `${trackInnerW}px`;
      thumb.style.transform = 'translateX(0px)';
      track.setAttribute('aria-valuenow', '0');
      return;
    }

    const thumbW = Math.max(48, Math.round((clientW / scrollW) * trackInnerW));
    const maxScroll = scrollW - clientW;
    const maxThumbX = trackInnerW - thumbW;
    const ratio = scrollBox.scrollLeft / maxScroll;
    const thumbX = Math.round(ratio * maxThumbX);

    thumb.style.width = `${thumbW}px`;
    thumb.style.transform = `translateX(${thumbX}px)`;
    track.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
  }, []);

  useEffect(() => {
    updateScrollbar();
    window.addEventListener('resize', updateScrollbar);
    return () => window.removeEventListener('resize', updateScrollbar);
  }, [updateScrollbar, filteredRows]);

  const handleThumbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const scrollBox = scrollBoxRef.current;
    if (!scrollBox) return;
    dragStateRef.current = {
      isDragging: true,
      startX: e.clientX,
      startScrollLeft: scrollBox.scrollLeft,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.stopPropagation();
  };

  const handleThumbPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.isDragging) return;
    const scrollBox = scrollBoxRef.current;
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!scrollBox || !track || !thumb) return;

    const maxScroll = scrollBox.scrollWidth - scrollBox.clientWidth;
    const trackInnerW = track.clientWidth - 24;
    const maxThumbX = trackInnerW - thumb.offsetWidth;
    if (maxScroll > 0 && maxThumbX > 0) {
      const dx = e.clientX - dragStateRef.current.startX;
      scrollBox.scrollLeft =
        dragStateRef.current.startScrollLeft + (dx / maxThumbX) * maxScroll;
    }
  };

  const handleThumbPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStateRef.current.isDragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const scrollBox = scrollBoxRef.current;
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!scrollBox || !track || !thumb || e.target === thumb) return;

    const rect = track.getBoundingClientRect();
    const clickX = e.clientX - rect.left - 12;
    const trackInnerW = track.clientWidth - 24;
    const thumbW = thumb.offsetWidth;
    const maxThumbX = trackInnerW - thumbW;
    const maxScroll = scrollBox.scrollWidth - scrollBox.clientWidth;
    if (maxScroll > 0 && maxThumbX > 0) {
      const targetThumbX = Math.max(
        0,
        Math.min(maxThumbX, clickX - thumbW / 2),
      );
      scrollBox.scrollTo({
        left: (targetThumbX / maxThumbX) * maxScroll,
        behavior: 'smooth',
      });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Toolbar Filter & Pencarian */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="group"
          aria-label="Filter status stok"
          className="inline-flex flex-wrap items-center gap-2"
        >
          {(
            [
              { key: 'semua', label: 'Semua', count: counts.semua },
              { key: 'menipis', label: 'Menipis', count: counts.menipis },
              { key: 'habis', label: 'Habis', count: counts.habis },
            ] as const
          ).map((tab) => {
            const isSelected = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setActiveFilter(tab.key)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-4 py-1.5 text-[13px] font-medium transition-colors ${
                  isSelected
                    ? 'border-[#164A35] bg-[#164A35] text-white'
                    : 'border-[#E2E6E3] bg-white text-[#4F5B54] hover:bg-[#F3F4F0] hover:text-[#191C1A]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && tab.key !== 'semua' && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-[#EDEEEB] text-[#191C1A]'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <form
          role="search"
          className="relative flex w-full items-center sm:w-64"
          onSubmit={(e) => e.preventDefault()}
        >
          <Search
            className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-[#717973]"
            aria-hidden="true"
          />
          <input
            id="material-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Cari material"
            placeholder="Cari material"
            className="w-full rounded-[10px] border border-[#E2E6E3] bg-white py-2 pl-10 pr-4 text-[14px] text-[#191C1A] placeholder-[#717973] transition-colors focus:border-[#164A35] focus:outline-none focus:ring-2 focus:ring-[#164A35]"
          />
        </form>
      </div>

      {/* Tabel Bahan Baku */}
      <div className="w-full overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white">
        <div
          id="table-scroll-container"
          ref={scrollBoxRef}
          onScroll={updateScrollbar}
          className="table-scroll-x w-full overflow-x-auto"
        >
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E2E6E3] bg-[#F3F4F0]">
                <th
                  scope="col"
                  className="whitespace-nowrap py-3.5 pl-6 pr-2 text-[13px] font-medium text-[#4F5B54]"
                >
                  Material
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-2 py-3.5 text-[13px] font-medium text-[#4F5B54]"
                >
                  Masuk
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-2 py-3.5 text-[13px] font-medium text-[#4F5B54]"
                >
                  Terpakai
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-2 py-3.5 text-[13px] font-medium text-[#4F5B54]"
                >
                  Rusak
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-2 py-3.5 text-[13px] font-medium text-[#4F5B54]"
                >
                  Sisa
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-2 py-3.5 text-[13px] font-medium text-[#4F5B54]"
                >
                  Kadaluarsa
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-2 py-3.5 text-[13px] font-medium text-[#4F5B54]"
                >
                  Status
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap py-3.5 pl-2 pr-6 text-center text-[13px] font-medium text-[#4F5B54]"
                >
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6E3] bg-white">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-6 py-10 text-center text-[14px] text-[#4F5B54]"
                  >
                    Tidak ada bahan baku yang sesuai dengan filter atau pencarian.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr
                    key={row.kode_bahan}
                    className="transition-colors hover:bg-[#F3F4F0]"
                  >
                    <td className="whitespace-nowrap py-4 pl-6 pr-2">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[14px] font-semibold text-[#191C1A]">
                          {row.nama_bahan}
                        </span>
                        <span className="text-[13px] text-[#4F5B54]">
                          {row.kode_bahan} · Min {formatNumberId(row.stok_minimum)}{' '}
                          {row.satuan}
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-2 py-4 text-[14px] tabular-nums text-[#191C1A]">
                      {formatNumberId(row.total_masuk)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-4 text-[14px] tabular-nums text-[#191C1A]">
                      {formatNumberId(row.total_terpakai)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-4 text-[14px] tabular-nums text-[#191C1A]">
                      {formatNumberId(row.total_rusak)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-4 text-[14px] font-semibold tabular-nums text-[#191C1A]">
                      {formatNumberId(row.sisa)} {row.satuan}
                    </td>
                    <td className="whitespace-nowrap px-2 py-4 text-[14px] tabular-nums">
                      <div className="flex flex-col gap-0.5">
                        <span
                          className={
                            row.expiry_status === 'kedaluwarsa' && row.sisa > 0
                              ? 'font-semibold text-[#BA1A1A]'
                              : row.expiry_status === 'mendekati' && row.sisa > 0
                                ? 'font-semibold text-[#B45309]'
                                : 'text-[#4F5B54]'
                          }
                        >
                          {formatDateId(row.nearest_expiry)}
                        </span>
                        {row.sisa > 0 &&
                          row.nearest_expiry &&
                          row.nearest_expiry_days !== null &&
                          row.expiry_status !== 'aman' && (
                            <span
                              className={`text-[12px] ${
                                row.expiry_status === 'kedaluwarsa'
                                  ? 'text-[#BA1A1A]'
                                  : 'text-[#B45309]'
                              }`}
                            >
                              {row.nearest_expiry_days <= 0
                                ? `Lewat ${Math.abs(row.nearest_expiry_days)} hari`
                                : `${row.nearest_expiry_days} hari lagi (FEFO)`}
                            </span>
                          )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-2 py-4">
                      {row.status === 'Aman' && (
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
                      {row.status === 'Stok menipis' && (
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
                      {row.status === 'Habis' && (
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
                    </td>
                    <td className="whitespace-nowrap py-4 pl-2 pr-6 text-center">
                      <div className="inline-flex items-center justify-center gap-1.5">
                        {canAddStock && (
                          <button
                            type="button"
                            onClick={() => onOpenStokMasuk(row.kode_bahan)}
                            title={`Catat stok masuk ${row.nama_bahan}`}
                            className="inline-flex items-center gap-1 rounded-[6px] bg-[#164A35] px-2.5 py-1.5 text-[12px] font-semibold text-white transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35]"
                          >
                            <Plus className="h-[15px] w-[15px]" aria-hidden="true" />
                            <span>Stok</span>
                          </button>
                        )}
                        {canAdjust && (
                          <button
                            type="button"
                            onClick={() => onOpenHitungUlang(row.kode_bahan)}
                            title={`Penyesuaian / hitung ulang ${row.nama_bahan}`}
                            className="inline-flex items-center gap-1 rounded-[6px] border border-[#E2E6E3] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#191C1A] transition-colors hover:bg-[#F3F4F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35]"
                          >
                            <SlidersHorizontal
                              className="h-[14px] w-[14px]"
                              aria-hidden="true"
                            />
                            <span>Hitung Ulang</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenDetail(row.kode_bahan)}
                          className="inline-flex items-center gap-1 rounded-[6px] border border-[#E2E6E3] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#191C1A] transition-colors hover:bg-[#F3F4F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35]"
                        >
                          <Eye className="h-[14px] w-[14px]" aria-hidden="true" />
                          <span>Detail</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Scrollbar Tipis Menyatu */}
        <div
          id="table-scrollbar-track"
          ref={trackRef}
          onClick={handleTrackClick}
          role="scrollbar"
          aria-controls="table-scroll-container"
          aria-orientation="horizontal"
          aria-valuenow={0}
          aria-valuemin={0}
          aria-valuemax={100}
          className="flex h-3.5 w-full cursor-pointer select-none items-center border-t border-[#E2E6E3] bg-[#F3F4F0] px-3"
        >
          <div
            id="table-scrollbar-thumb"
            ref={thumbRef}
            onPointerDown={handleThumbPointerDown}
            onPointerMove={handleThumbPointerMove}
            onPointerUp={handleThumbPointerUp}
            className="h-1.5 rounded-full bg-[#717973]/60 transition-colors hover:bg-[#717973]"
            style={{ width: '72%', transform: 'translateX(0px)' }}
          />
        </div>
      </div>
    </div>
  );
}
