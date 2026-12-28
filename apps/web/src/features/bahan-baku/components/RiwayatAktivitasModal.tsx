'use client';

import { useEffect, useState } from 'react';
import { Clock, X } from 'lucide-react';
import { ShowMoreControl } from '@/components/ShowMoreControl';
import { formatDateTimeId } from '../rules';
import type { LogAktivitas } from '../types';

const PAGE_SIZE = 10;

interface RiwayatAktivitasModalProps {
  open: boolean;
  logs: LogAktivitas[];
  onClose: () => void;
}

export function RiwayatAktivitasModal({
  open,
  logs,
  onClose,
}: RiwayatAktivitasModalProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    if (!open) return;
    setVisibleCount(PAGE_SIZE);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const visibleLogs = logs.slice(0, visibleCount);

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
        aria-labelledby="modal-riwayat-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E6E3] px-6 py-5">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-[#164A35]" aria-hidden="true" />
            <div>
              <h2
                id="modal-riwayat-title"
                className="jj-headline text-[20px] font-bold leading-[28px] text-[#191C1A]"
              >
                Riwayat Aktivitas
              </h2>
              <p className="text-[13px] text-[#4F5B54]">
                Catatan perubahan permanen; data tidak dihapus, koreksi lewat penyesuaian beralasan.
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

        <div className="overflow-y-auto p-6">
          {logs.length === 0 ? (
            <p className="text-center text-[14px] text-[#4F5B54]">
              Belum ada aktivitas tercatat di sesi ini.
            </p>
          ) : (
            <>
              <ul className="divide-y divide-[#E2E6E3] rounded-xl border border-[#E2E6E3]">
                {visibleLogs.map((log) => (
                  <li key={log.id} className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-[#D2E8DA] px-2.5 py-0.5 text-[11px] font-semibold text-[#003321]">
                        {log.aksi}
                      </span>
                      <span className="text-[12px] tabular-nums text-[#4F5B54]">
                        {formatDateTimeId(log.waktu)}
                      </span>
                    </div>
                    <p className="mt-2 text-[14px] font-medium text-[#191C1A]">
                      {log.keterangan}
                    </p>
                    <p className="mt-1 text-[12px] text-[#4F5B54]">
                      Dicatat oleh: <strong>{log.nama_pengguna}</strong>
                      {log.peran_pengguna ? ` (${log.peran_pengguna})` : ''}
                    </p>
                  </li>
                ))}
              </ul>
              <ShowMoreControl
                shownCount={visibleLogs.length}
                totalCount={logs.length}
                pageSize={PAGE_SIZE}
                itemLabel="aktivitas"
                bordered={false}
                onShowMore={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                onShowLess={() => setVisibleCount(PAGE_SIZE)}
              />
            </>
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
