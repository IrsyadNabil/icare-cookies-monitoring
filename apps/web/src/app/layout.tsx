import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { QueryProvider } from '@/providers/query-provider';
import './globals.css';

const satoshi = localFont({
  src: [
    {
      path: './fonts/Satoshi-Regular.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: './fonts/Satoshi-Medium.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: './fonts/Satoshi-Bold.woff2',
      weight: '700',
      style: 'normal',
    },
    {
      path: './fonts/Satoshi-Black.woff2',
      weight: '900',
      style: 'normal',
    },
  ],
  variable: '--font-satoshi',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'MAIZSTOCK | Smart Inventory & Production System',
  description:
    'Sistem digital pengelolaan stok bahan baku, produksi, dan persediaan produk jadi cookies Maizie — ICARE Pasuruan · Koperasi Jagung Jaya Abadi.',
  icons: {
    icon: '/images/logo-maizstock.svg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={satoshi.variable}>
      <body className="min-h-screen bg-[#f6f8f6] text-[#1d1d1f] antialiased">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );

}
