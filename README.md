# Monitoring Produksi Cookies Jagung

Aplikasi web untuk mencatat stok bahan baku, kemasan, label, perlengkapan, dan produk per batch.
Acuan kebutuhan: [docs/requirement.md](docs/requirement.md) (salinan Excel). Tugas tiap orang: [docs/TUGAS.md](docs/TUGAS.md).

**Status:** baru kerangka. Belum ada fitur, migrasi, atau data awal.

## Stack
Next.js, Tailwind CSS (web) · NestJS (API) · PostgreSQL, Prisma · Redis.
Library lain (shadcn/ui, TanStack Query, React Hook Form, Zod, Passport, BullMQ, ExcelJS, pdfmake, Playwright) dipasang saat fiturnya dikerjakan.

## Menjalankan
Butuh Node.js 20+ dan Docker.

```bash
npm install
cp .env.example .env
docker compose up -d
npm run db:migrate
npm run build -w @cookies/shared
npm run db:seed          # data contoh + ADMIN pertama; isi INITIAL_ADMIN_* di .env dulu
npm run dev:web   # http://localhost:3000
npm run dev:api   # http://localhost:3001 (terminal lain)
```

## Akun ADMIN pertama
Tidak ada akun atau password bawaan. Isi `INITIAL_ADMIN_USERNAME` dan `INITIAL_ADMIN_PASSWORD` (minimal 12 karakter), lalu jalankan `npm run db:create-admin`. Kalau sudah ada ADMIN aktif, tidak ada yang diubah. Akun peran lain dibuat ADMIN lewat menu Akun.

## Deployment awal
1. Set `NODE_ENV=production`, `DATABASE_URL`, `SESSION_SECRET`, `CORS_ORIGIN`, dan `API_PROXY_TARGET` (saat build web).
2. `npm ci && npm run db:generate && npx prisma migrate deploy`
3. `npm run build`
4. Buat ADMIN pertama (lihat di atas), lalu hapus `INITIAL_ADMIN_PASSWORD` dari environment.

Jangan jalankan `db:seed` di production. Database yang pernah di-seed versi lama masih menyimpan akun `admin`, `operator`, `pengurus`, dan `pembina` dengan password lama: ganti password atau nonaktifkan semuanya lewat menu Akun.

## Definisi stok produk
- `jumlah_diproduksi`: kemasan produk jadi (layak jual).
- `jumlah_reject`: produk gagal, dicatat terpisah dan dipakai untuk menghitung pemakaian bahan.
- Sisa stok = `jumlah_diproduksi` − total produk keluar.

Definisi ini mengikuti kode dan form saat ini; konfirmasi ke pemohon masih diperlukan.

## Struktur
```
apps/web          frontend
apps/api          backend (buat satu module per fitur di src/)
packages/shared   tipe dan skema bersama
prisma            schema.prisma (15 tabel)
docs              requirement dan pembagian tugas
```
