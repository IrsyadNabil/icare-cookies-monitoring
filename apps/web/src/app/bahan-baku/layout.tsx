import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Bahan Baku | iCare BRMP',
  description:
    'Monitoring penerimaan, pemakaian batch, penyesuaian stok, dan kedaluwarsa bahan baku cookies jagung.',
};

export default function BahanBakuLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}