import type { Metadata } from 'next';
import { Figtree } from 'next/font/google';
import './globals.css';

const figtree = Figtree({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-figtree',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Monitoring Cookies Jagung',
  description: 'Aplikasi pencatatan batch produksi cookies jagung KWT Dahlia Indah',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={figtree.variable}>
      <body className="min-h-screen bg-[#F5F7F5] font-sans text-base text-zinc-900 antialiased">
        {children}
      </body>
    </html>
  );
}
