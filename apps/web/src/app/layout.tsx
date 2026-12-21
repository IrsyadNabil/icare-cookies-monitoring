import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Monitoring Cookies Jagung",
  description: "Monitoring produksi cookies jagung",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body
      >
        {children}
      </body>
    </html>
  );
}
