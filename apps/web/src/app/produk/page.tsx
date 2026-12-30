'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { PageTabs } from '@/components/PageTabs';
import { ProdukJadiSection } from '@/components/ProdukJadiSection';
import { ProdukKeluarSection } from '@/components/ProdukKeluarSection';

const TABS = [
  { value: 'jadi', label: 'Produk Jadi' },
  { value: 'keluar', label: 'Produk Keluar' },
];

function ProdukPageContent() {
  const router = useRouter();
  const tab = useSearchParams().get('tab') === 'keluar' ? 'keluar' : 'jadi';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
          Produk
        </h1>
        <p className="mt-1 text-base text-zinc-600">
          Stok produk jadi per batch dan distribusinya.
        </p>
      </div>
      <PageTabs
        label="Bagian menu produk"
        tabs={TABS}
        active={tab}
        onChange={(t) => router.replace(`/produk?tab=${t}`, { scroll: false })}
      />
      {tab === 'jadi' ? <ProdukJadiSection /> : <ProdukKeluarSection />}
    </div>
  );
}

export default function ProdukPage() {
  return (
    <AppShell allowedRoles={['ADMIN', 'OPERATOR', 'PENGURUS', 'PEMBINA']}>
      <Suspense
        fallback={
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-10 text-center text-base text-zinc-500">
            Memuat halaman produk...
          </div>
        }
      >
        <ProdukPageContent />
      </Suspense>
    </AppShell>
  );
}
