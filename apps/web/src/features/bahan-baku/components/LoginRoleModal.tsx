'use client';

import { useEffect } from 'react';
import { Check, ShieldCheck, X } from 'lucide-react';
import type { PenggunaDemo } from '../types';

interface LoginRoleModalProps {
  open: boolean;
  users: PenggunaDemo[];
  currentUser: PenggunaDemo;
  onClose: () => void;
  onSelectUser: (user: PenggunaDemo) => void;
}

export function LoginRoleModal({
  open,
  users,
  currentUser,
  onClose,
  onSelectUser,
}: LoginRoleModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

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
        aria-labelledby="modal-login-role-title"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#E2E6E3] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E6E3] px-6 py-5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#164A35]" aria-hidden="true" />
            <div>
              <h2
                id="modal-login-role-title"
                className="jj-headline text-[20px] font-bold leading-[28px] text-[#191C1A]"
              >
                Pratinjau Peran &amp; Login (E-01)
              </h2>
              <p className="text-[13px] text-[#4F5B54]">
                Pilih peran pengguna untuk mencoba hak akses di mode demo.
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

        <div className="flex flex-col gap-3 p-6">
          {users.map((user) => {
            const selected = user.id === currentUser.id;
            return (
              <button
                key={user.id}
                type="button"
                onClick={() => {
                  onSelectUser(user);
                  onClose();
                }}
                className={`flex items-start justify-between gap-4 rounded-xl border p-4 text-left transition-colors ${
                  selected
                    ? 'border-[#164A35] bg-[#D5ECD9]/35'
                    : 'border-[#E2E6E3] bg-white hover:bg-[#F3F4F0]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#113726] text-[13px] font-semibold text-white">
                    {user.inisial}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-[#191C1A]">
                        {user.nama}
                      </span>
                      <span className="rounded-full bg-[#D2E8DA] px-2.5 py-0.5 text-[11px] font-semibold text-[#003321]">
                        {user.labelPeran}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] text-[#4F5B54]">
                      {user.deskripsiAkses}
                    </p>
                  </div>
                </div>

                {selected && (
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#164A35] text-white">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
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
