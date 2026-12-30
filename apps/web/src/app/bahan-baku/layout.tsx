import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Bahan Baku | MAIZSTOCK',
  description:
    'Pengelolaan penerimaan, pemakaian batch, penyesuaian stok, dan kedaluwarsa bahan baku cookies Maizie.',
};

export default function BahanBakuLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}