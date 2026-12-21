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
npm run db:migrate -- --name init
npm run dev:web   # http://localhost:3000
npm run dev:api   # http://localhost:3001 (terminal lain)
```

## Struktur
```
apps/web          frontend
apps/api          backend (buat satu module per fitur di src/)
packages/shared   tipe dan skema bersama
prisma            schema.prisma (15 tabel)
docs              requirement dan pembagian tugas
```

## Cara kerja tim
1. `git switch -c fitur/nama-fitur` dari `main` terbaru.
2. Commit kecil, lalu buka Pull Request ke `main`. Direview Albert.
3. Gabungkan setiap hari.
4. Perubahan `schema.prisma` hanya lewat Albert.
5. Jangan commit file `.env`.

## Hari 1 (bersama, sebelum coding fitur)
- [ ] Sepakati skema, termasuk `password_hash` dan perlu tidaknya `id_bahan_masuk` (D-09)
- [ ] Commit migrasi pertama dan data awal dari Contoh Data
- [ ] Sepakati kontrak API
- [ ] Komponen UI dasar, login tiruan, fungsi hitung sisa stok (R-01)
