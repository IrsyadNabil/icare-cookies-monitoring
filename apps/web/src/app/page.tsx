import Link from 'next/link';
import { AppNav } from '@/components/AppNav';

export default function Home() {
  return (
    <div className="min-h-screen bg-[#F5F7F5]">
      <AppNav />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            Ringkasan Kerja
          </h1>
          <p className="mt-1 text-base text-zinc-600">
            Pilih menu di bawah untuk mengelola produksi harian cookies jagung.
          </p>
        </div>

        <section className="divide-y divide-emerald-100 overflow-hidden rounded-3xl border border-zinc-200/80 bg-white">
          <Link
            href="/batches"
            className="flex flex-col gap-3 px-5 py-5 transition hover:bg-emerald-50/40 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-6"
          >
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">
                Daftar Batch Produksi
              </h2>
              <p className="mt-0.5 text-base text-zinc-600">
                Pantau stok sisa, status expired, dan urutan pengeluaran FEFO.
              </p>
            </div>
            <span className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-emerald-200 bg-white px-5 text-base font-medium text-emerald-800 sm:w-auto">
              Buka
            </span>
          </Link>

          <Link
            href="/batches/baru"
            className="flex flex-col gap-3 px-5 py-5 transition hover:bg-emerald-50/40 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-6"
          >
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">
                Form Batch Satu Layar
              </h2>
              <p className="mt-0.5 text-base text-zinc-600">
                Catat info batch, hasil produksi, dan pemakaian material dalam
                satu langkah.
              </p>
            </div>
            <span className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-emerald-700 px-5 text-base font-semibold text-white sm:w-auto">
              + Catat Produksi
            </span>
          </Link>

          <Link
            href="/produk"
            className="flex flex-col gap-3 px-5 py-5 transition hover:bg-emerald-50/40 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-6"
          >
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">
                Master Produk
              </h2>
              <p className="mt-0.5 text-base text-zinc-600">
                Kelola varian produk dan masa simpan (hari) untuk expired
                otomatis.
              </p>
            </div>
            <span className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-emerald-200 bg-white px-5 text-base font-medium text-emerald-800 sm:w-auto">
              Kelola
            </span>
          </Link>
        </section>
      </main>
    </div>
  );
}
