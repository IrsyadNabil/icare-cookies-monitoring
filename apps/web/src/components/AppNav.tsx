'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV_ITEMS = [
  { href: '/batches', label: 'Batch Produksi' },
  { href: '/produk', label: 'Master Produk' },
];

export function AppNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-20 border-b border-emerald-100 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto max-w-5xl px-4 py-3 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-6">
            <Link
              href="/batches"
              className="flex min-h-[44px] items-center whitespace-nowrap text-base font-bold tracking-tight text-emerald-900 sm:text-lg"
            >
              Cookies Jagung
            </Link>

            <nav
              aria-label="Navigasi utama"
              className="hidden items-center gap-1 sm:flex"
            >
              {NAV_ITEMS.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href === '/batches' &&
                    pathname.startsWith('/batches') &&
                    pathname !== '/batches/baru');
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex min-h-[44px] items-center rounded-full px-4 text-base font-medium transition ${
                      active
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'text-zinc-600 hover:bg-emerald-50/50 hover:text-emerald-800'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <Link
            href="/batches/baru"
            className="inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-full bg-emerald-700 px-4 text-sm font-semibold text-white transition hover:bg-emerald-800 sm:px-5 sm:text-base"
          >
            + Catat Produksi
          </Link>
        </div>

        {/* Bar navigasi khusus layar HP agar tetap lega & tidak berdesakan */}
        <nav
          aria-label="Navigasi seluler"
          className="mt-2 grid grid-cols-2 gap-2 sm:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href ||
              (item.href === '/batches' &&
                pathname.startsWith('/batches') &&
                pathname !== '/batches/baru');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-[44px] items-center justify-center rounded-full px-3 text-sm font-medium transition ${
                  active
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border border-zinc-200 bg-white text-zinc-700'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
