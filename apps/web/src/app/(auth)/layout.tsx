export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <main className="min-h-dvh w-full bg-[#F6F8F6]">{children}</main>;
}
