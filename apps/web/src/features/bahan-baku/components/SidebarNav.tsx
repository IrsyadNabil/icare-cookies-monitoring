'use client';

import Link from 'next/link';
import {
  Briefcase,
  Clock,
  FileText,
  Layers,
  Leaf,
  LogOut,
  Package,
  SlidersHorizontal,
  Tag,
  X,
} from 'lucide-react';
import type { PenggunaDemo } from '../types';

interface SidebarNavProps {
  currentUser: PenggunaDemo;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenRiwayat: () => void;
  onOpenMaster: () => void;
}

export function SidebarNav({
  currentUser,
  mobileOpen,
  onCloseMobile,
  onOpenRiwayat,
  onOpenMaster,
}: SidebarNavProps) {
  const navContent = (
    <div className="flex h-full flex-col justify-between bg-[#113726] text-white">
      <div>
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#2E5D47] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#D5ECD9] text-[#113726]">
              <Leaf className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="jj-headline text-[16px] font-semibold leading-tight text-white">
                Jagung Jaya
              </div>
              <div className="text-[13px] leading-[18px] text-[#9FB8AA]">
                Koperasi · ICARE BRMP
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu navigasi"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#9FB8AA] hover:bg-[#2E5D47] hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Menu Navigasi */}
        <nav aria-label="Navigasi utama" className="flex flex-col gap-6 px-3 py-5">
          {/* Grup: INVENTARIS */}
          <div className="flex flex-col gap-1">
            <div className="px-3 pb-1.5 text-[12px] font-semibold uppercase tracking-[0.6px] text-[#9FB8AA]">
              INVENTARIS
            </div>
            <Link
              href="/bahan-baku"
              aria-current="page"
              onClick={onCloseMobile}
              className="flex min-h-[42px] items-center gap-3 rounded-lg bg-[#2E5D47] px-3 py-2 text-[14px] font-semibold text-white transition-colors"
            >
              <Leaf className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span>Bahan Baku</span>
            </Link>
            <Link
              href="/#stok-utama"
              onClick={onCloseMobile}
              className="flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#2E5D47]/60"
            >
              <Package
                className="h-[18px] w-[18px] shrink-0 text-[#9FB8AA]"
                aria-hidden="true"
              />
              <span>Kemasan</span>
            </Link>
            <Link
              href="/#stok-utama"
              onClick={onCloseMobile}
              className="flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#2E5D47]/60"
            >
              <Tag
                className="h-[18px] w-[18px] shrink-0 text-[#9FB8AA]"
                aria-hidden="true"
              />
              <span>Label</span>
            </Link>
            <Link
              href="/perlengkapan"
              onClick={onCloseMobile}
              className="flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#2E5D47]/60"
            >
              <Briefcase
                className="h-[18px] w-[18px] shrink-0 text-[#9FB8AA]"
                aria-hidden="true"
              />
              <span>Perlengkapan</span>
            </Link>
          </div>

          {/* Grup: PRODUKSI */}
          <div className="flex flex-col gap-1">
            <div className="px-3 pb-1.5 text-[12px] font-semibold uppercase tracking-[0.6px] text-[#9FB8AA]">
              PRODUKSI
            </div>
            <Link
              href="/#stok-utama"
              onClick={onCloseMobile}
              className="flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#2E5D47]/60"
            >
              <Layers
                className="h-[18px] w-[18px] shrink-0 text-[#9FB8AA]"
                aria-hidden="true"
              />
              <span>Batch Produksi</span>
            </Link>
            <Link
              href="/produk-keluar"
              onClick={onCloseMobile}
              className="flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#2E5D47]/60"
            >
              <LogOut
                className="h-[18px] w-[18px] shrink-0 text-[#9FB8AA]"
                aria-hidden="true"
              />
              <span>Produk Keluar</span>
            </Link>
          </div>

          {/* Grup: MANAJEMEN */}
          <div className="flex flex-col gap-1">
            <div className="px-3 pb-1.5 text-[12px] font-semibold uppercase tracking-[0.6px] text-[#9FB8AA]">
              MANAJEMEN
            </div>
            {(currentUser.peran === 'ADMIN' ||
              currentUser.peran === 'PENGURUS' ||
              currentUser.peran === 'PEMBINA') && (
              <Link
                href="/laporan"
                onClick={onCloseMobile}
                className="flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#2E5D47]/60"
              >
                <FileText
                  className="h-[18px] w-[18px] shrink-0 text-[#9FB8AA]"
                  aria-hidden="true"
                />
                <span>Laporan</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                onOpenRiwayat();
              }}
              className="flex min-h-[42px] w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-white transition-colors hover:bg-[#2E5D47]/60"
            >
              <Clock
                className="h-[18px] w-[18px] shrink-0 text-[#9FB8AA]"
                aria-hidden="true"
              />
              <span>Riwayat Aktivitas</span>
            </button>
            {currentUser.peran === 'ADMIN' && (
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onOpenMaster();
                }}
                className="flex min-h-[42px] w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-white transition-colors hover:bg-[#2E5D47]/60"
              >
                <SlidersHorizontal
                  className="h-[18px] w-[18px] shrink-0 text-[#9FB8AA]"
                  aria-hidden="true"
                />
                <span>Pengaturan</span>
              </button>
            )}
          </div>
        </nav>
      </div>

      {/* Kartu Profil Pengguna */}
      <div className="p-3">
        <div className="flex items-center gap-3 rounded-[10px] border border-[#2E5D47] bg-[#113726] p-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#D5ECD9] text-[14px] font-semibold text-[#113726]">
            {currentUser.inisial}
          </div>
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold leading-tight text-white">
              {currentUser.nama}
            </div>
            <div className="truncate text-[13px] leading-[18px] text-[#9FB8AA]">
              {currentUser.labelPeran} · Mode demo
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block lg:min-h-screen">
        <div className="sticky top-0 h-screen overflow-y-auto">{navContent}</div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Menu navigasi">
          <div
            className="fixed inset-0 bg-[#191C1A]/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] shrink-0 shadow-xl overflow-y-auto">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
