'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface IsiKonfirmasi {
  judul: string;
  /** Ringkasan data yang akan disimpan: [label, nilai] */
  rincian: [string, string | number][];
  /** Peringatan tambahan, mis. ada isian yang tidak ikut tersimpan */
  catatan?: string;
}

function Dialog({
  judul,
  rincian,
  catatan,
  onPilih,
}: IsiKonfirmasi & { onPilih: (ya: boolean) => void }) {
  const tombolBatal = useRef<HTMLButtonElement>(null);
  const tombolSimpan = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const sebelumnya = document.activeElement as HTMLElement | null;
    // Fokus ke "Batal": menekan Enter dua kali tidak langsung menyimpan
    tombolBatal.current?.focus();

    // Fase capture di window: Esc hanya menutup dialog ini, bukan pop up di bawahnya
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onPilih(false);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const tujuan =
          document.activeElement === tombolBatal.current ? tombolSimpan : tombolBatal;
        tujuan.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      sebelumnya?.focus();
    };
  }, [onPilih]);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/35 p-4 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onPilih(false);
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="judul-konfirmasi"
        aria-describedby="rincian-konfirmasi"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#E2E6E3] bg-white p-6 text-[#172B27] shadow-xl"
      >
        <h2 id="judul-konfirmasi" className="text-lg font-bold">
          {judul}
        </h2>
        <div id="rincian-konfirmasi">
          <dl className="mt-3 divide-y divide-[#E2E6E3] rounded-xl border border-[#CBD4CF] px-4 text-base">
            {rincian.map(([label, nilai], i) => (
              <div key={`${label}-${i}`} className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#4F5B54]">{label}</dt>
                <dd className="break-words text-right font-semibold">{nilai}</dd>
              </div>
            ))}
          </dl>
          {catatan && (
            <p className="mt-3 rounded-xl border border-[#F5BD28] bg-[#FEF7E2] px-4 py-3 text-base">
              {catatan}
            </p>
          )}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            ref={tombolBatal}
            type="button"
            onClick={() => onPilih(false)}
            className="min-h-[44px] rounded-xl border border-[#172B27]/25 bg-white text-base font-semibold hover:bg-[#F5F7F5]"
          >
            Batal
          </button>
          <button
            ref={tombolSimpan}
            type="button"
            onClick={(e) => {
              // Klik ganda pada tombol simpan di form tidak boleh tembus ke sini
              if (e.detail > 1) return;
              onPilih(true);
            }}
            className="min-h-[44px] rounded-xl bg-[#075B46] text-base font-semibold text-white hover:bg-[#07966D]"
          >
            Ya, simpan
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Pemakaian:
 *   const { konfirmasi, dialogKonfirmasi } = useKonfirmasi();
 *   if (!(await konfirmasi({ judul, rincian }))) return;
 *   ...lalu render {dialogKonfirmasi} di JSX.
 */
export function useKonfirmasi() {
  const [isi, setIsi] = useState<IsiKonfirmasi | null>(null);
  const jawab = useRef<((ya: boolean) => void) | null>(null);

  const pilih = useCallback((ya: boolean) => {
    jawab.current?.(ya);
    jawab.current = null;
    setIsi(null);
  }, []);

  const konfirmasi = useCallback((baru: IsiKonfirmasi) => {
    // Sudah ada dialog terbuka: kiriman kedua diabaikan
    if (jawab.current) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      jawab.current = resolve;
      setIsi(baru);
    });
  }, []);

  const dialogKonfirmasi = isi ? <Dialog {...isi} onPilih={pilih} /> : null;

  return { konfirmasi, dialogKonfirmasi };
}
