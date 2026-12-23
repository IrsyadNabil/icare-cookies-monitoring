'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  Calendar,
  ChevronRight,
  Menu,
  X,
} from 'lucide-react';
import type { BahanNotification } from '../types';

interface TopHeaderProps {
  dateLabel: string;
  notifications: BahanNotification[];
  onOpenMobileMenu: () => void;
  onOpenLoginModal: () => void;
  onSelectNotificationMaterial: (kodeBahan: string) => void;
}

export function TopHeader({
  dateLabel,
  notifications,
  onOpenMobileMenu,
  onOpenLoginModal,
  onSelectNotificationMaterial,
}: TopHeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!notifOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [notifOpen]);

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E6E3] bg-white px-4 py-3.5 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#E2E6E3] bg-white text-[#191C1A] hover:bg-[#F3F4F0] lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[14px]">
          <Link
            href="/"
            className="text-[#4F5B54] transition-colors hover:text-[#164A35]"
          >
            Ruang Kerja
          </Link>
          <ChevronRight className="h-4 w-4 text-[#717973]" aria-hidden="true" />
          <span className="font-semibold text-[#191C1A]">Bahan Baku</span>
        </nav>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden items-center gap-2 text-[14px] text-[#4F5B54] sm:flex mr-1">
          <Calendar className="h-[18px] w-[18px]" aria-hidden="true" />
          <span>{dateLabel}</span>
        </div>

        {/* Notifikasi Popover (E-05, A-04, A-11, A-12) */}
        <div className="relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label={`Notifikasi (${notifications.length} peringatan)`}
            aria-expanded={notifOpen}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#E2E6E3] bg-white text-[#191C1A] transition-colors hover:bg-[#F3F4F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35]"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {notifications.length > 0 && (
              <span
                role="status"
                aria-label={`${notifications.length} notifikasi baru`}
                className="absolute right-2.5 top-2 h-2 w-2 rounded-full bg-[#B45309]"
              />
            )}
          </button>

          {notifOpen && (
            <div
              role="dialog"
              aria-label="Daftar peringatan bahan baku"
              className="fixed inset-x-4 top-[68px] z-40 rounded-2xl border border-[#E2E6E3] bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[380px]"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E6E3] px-4 py-3">
                <div>
                  <h2 className="jj-headline text-[15px] font-semibold text-[#191C1A]">
                    Peringatan Bahan Baku
                  </h2>
                  <p className="text-[12px] text-[#4F5B54]">
                    Stok minimum &amp; kedaluwarsa (FEFO)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  aria-label="Tutup panel notifikasi"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#4F5B54] hover:bg-[#F3F4F0]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {notifications.length === 0 ? (
                <div className="px-4 py-6 text-center">
                  <p className="text-[14px] font-semibold text-[#191C1A]">
                    Semua stok bahan baku aman
                  </p>
                  <p className="mt-1 text-[13px] text-[#4F5B54]">
                    Tidak ada bahan menipis atau mendekati kedaluwarsa.
                  </p>
                </div>
              ) : (
                <ul className="max-h-[60vh] divide-y divide-[#E2E6E3] overflow-y-auto">
                  {notifications.map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onSelectNotificationMaterial(n.kode_bahan);
                        }}
                        className="block w-full px-4 py-3.5 text-left transition-colors hover:bg-[#F3F4F0]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[14px] font-semibold text-[#191C1A]">
                            <AlertTriangle
                              className={`h-4 w-4 shrink-0 ${
                                n.level === 'kritis'
                                  ? 'text-[#BA1A1A]'
                                  : 'text-[#B45309]'
                              }`}
                              aria-hidden="true"
                            />
                            {n.judul}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              n.level === 'kritis'
                                ? 'bg-[#FFDAD6] text-[#93000A]'
                                : 'bg-[#FEF3C7] text-[#92400E]'
                            }`}
                          >
                            {n.level === 'kritis' ? 'Kritis' : 'Peringatan'}
                          </span>
                        </div>
                        <p className="mt-1 text-[13px] leading-[18px] text-[#4F5B54]">
                          {n.pesan}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenLoginModal}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-[10px] border border-[#E2E6E3] bg-white px-4 py-2 text-[14px] font-semibold text-[#191C1A] transition-colors hover:bg-[#F3F4F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164A35] focus-visible:ring-offset-2"
        >
          Lihat Login
        </button>
      </div>
    </header>
  );
}
