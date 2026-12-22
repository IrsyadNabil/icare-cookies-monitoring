import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Monitoring Cookies Jagung | ICARE BRMP',
  description:
    'Aplikasi monitoring stok bahan baku, kemasan, label, perlengkapan, dan produk per batch KWT Dahlia Indah.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={plusJakartaSans.variable}>
      <body className="min-h-screen bg-[#f4f6f8] text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
