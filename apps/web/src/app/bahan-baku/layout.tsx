import type { Metadata } from 'next';
import { Radio_Canada_Big, Red_Hat_Text } from 'next/font/google';
import './bahan-baku.css';

const redHatText = Red_Hat_Text({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-red-hat',
  display: 'swap',
});

const radioCanadaBig = Radio_Canada_Big({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-radio-canada',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Bahan Baku — Jagung Jaya | ICARE BRMP',
  description:
    'Monitoring penerimaan, pemakaian batch, penyesuaian stok, dan ketertelusuran kedaluwarsa bahan baku cookies jagung.',
};

export default function BahanBakuLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div
      className={`${redHatText.variable} ${radioCanadaBig.variable} jj-theme min-h-screen`}
    >
      {children}
    </div>
  );
}
