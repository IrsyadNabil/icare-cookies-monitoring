import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6 text-[#172B27]">
      <div className="w-full max-w-md rounded-2xl border border-[#E1E8E4] bg-white p-8 text-center">
        <h1 className="text-2xl font-bold">Halaman tidak ditemukan</h1>
        <p className="mt-2 text-base text-[#556B65]">
          Alamatnya mungkin salah ketik, atau halamannya sudah dipindahkan.
        </p>
        <Link href="/" className="mt-6 flex min-h-[44px] items-center justify-center rounded-xl bg-[#075B46] text-base font-semibold text-white hover:bg-[#07966D]">
          Ke Beranda
        </Link>
      </div>
    </main>
  );
}
