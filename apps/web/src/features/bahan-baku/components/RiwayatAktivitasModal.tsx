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
  loadError: string | null;
  onClose: () => void;
}

export function RiwayatAktivitasModal({
  open,
  logs,
  loadError,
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-riwayat-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-zinc-200/80 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-zinc-200/80 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-[#155E3E]" aria-hidden="true" />
            <div>
              <h2
                id="modal-riwayat-title"
                className="text-lg font-bold text-zinc-900"
              >
                Riwayat Aktivitas
              </h2>
              <p className="text-xs text-zinc-500">
                Catatan perubahan permanen; koreksi dilakukan lewat penyesuaian beralasan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          {logs.length === 0 ? (
            <p className="text-center text-sm text-zinc-500">
              {loadError
                ? `Riwayat gagal dimuat: ${loadError}`
                : 'Belum ada aktivitas tercatat di sesi ini.'}
            </p>
          ) : (
            <>
              <ul className="divide-y divide-zinc-200/80 rounded-2xl border border-zinc-200/80">
                {visibleLogs.map((log) => (
                  <li key={log.id} className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                        {log.aksi}
                      </span>
                      <span className="text-xs tabular-nums text-zinc-500">
                        {formatDateTimeId(log.waktu)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-medium text-zinc-900">
                      {log.keterangan}
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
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

        <div className="flex justify-end border-t border-zinc-200/80 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
