# ICARE — Monitoring Produksi Cookies Jagung

Aplikasi web untuk mencatat stok bahan baku, kemasan, label, perlengkapan, batch produksi, dan produk keluar pada produksi cookies jagung program ICARE (BRMP Yogyakarta).

Acuan kebutuhan: [docs/requirement.md](docs/requirement.md). Pembagian tugas: [docs/TUGAS.md](docs/TUGAS.md).

## Fitur

- **Beranda:** ringkasan stok, batch, dan peringatan stok menipis atau mendekati kedaluwarsa.
- **Bahan baku, kemasan & label, perlengkapan:** master data, stok masuk, penyesuaian, dan riwayat.
- **Produk dan batch produksi:** kode batch otomatis, tanggal kedaluwarsa, hasil dan reject, pemakaian material, serta isian resep otomatis untuk produk 250 g.
- **Produk keluar:** penjualan, sampel, hibah, atau rusak.
- **Laporan:** kartu stok, rekap produksi, stok dan kedaluwarsa, produk keluar, dan ketertelusuran batch, dengan ekspor Excel dan PDF.
- **Kelola akun:** akun, peran, dan riwayat perubahannya.

## Peran

| Aktivitas | Admin | Operator | Pengurus | Pembina |
|---|:-:|:-:|:-:|:-:|
| Melihat beranda dan stok | ✓ | ✓ | ✓ | ✓ |
| Stok masuk, buat batch, produk keluar | ✓ | ✓ | ✓ | |
| Penyesuaian dan koreksi data stok, hapus batch | ✓ | | ✓ | |
| Laporan | ✓ | | ✓ | ✓ |
| Master data dan kelola akun | ✓ | | | |

## Teknologi

| Bagian | Teknologi |
|---|---|
| Web | Next.js 15, React 19, Tailwind CSS 4, TanStack Query, React Hook Form |
| API | NestJS 11, Passport, express-session, Zod |
| Database | PostgreSQL 16, Prisma 6 |
| Ekspor | ExcelJS, pdfmake |

## Struktur

```
apps/web          frontend
apps/api          backend REST
packages/shared   tipe dan skema bersama
prisma            schema, migrasi, seed, pembuatan admin
scripts           backup dan restore database
deploy            contoh Caddyfile
docs              requirement, tugas, keamanan dan backup
```

## Menjalankan secara lokal

Butuh Node.js 20.12 atau lebih baru dan Docker.

```bash
npm install
cp .env.example .env
```

Isi `INITIAL_ADMIN_USERNAME` dan `INITIAL_ADMIN_PASSWORD` (minimal 12 karakter) di `.env`, lalu:

```bash
docker compose up -d
npm run db:migrate
npm run build -w @cookies/shared
npm run db:seed          # data contoh dan ADMIN pertama
npm run dev:api          # http://localhost:3001
npm run dev:web          # http://localhost:3000, di terminal lain
```

## Environment variable

| Nama | Dipakai | Keterangan |
|---|---|---|
| `DATABASE_URL` | API | Wajib, kecuali mode demo |
| `SESSION_SECRET` | API | Wajib di production |
| `REDIS_URL` | API | Wajib, kecuali mode demo non-production |
| `NODE_ENV` | API | Isi `production` saat deploy |
| `CORS_ORIGIN` | API | Default `http://localhost:3000` |
| `PORT` | API | Default `3001` |
| `API_PROXY_TARGET` | Web | Alamat API, wajib saat build production. Set di environment build atau `apps/web/.env.local` |
| `INITIAL_ADMIN_USERNAME`, `INITIAL_ADMIN_PASSWORD` | Skrip | Hanya untuk membuat ADMIN pertama |
| `USE_DEMO_DATA` | API | `true` untuk mencoba tanpa database. Ditolak di production, dan tidak semua fitur tersedia |

## Sesi login (Redis)

Sesi disimpan di Redis (`icare:sess:*`) selama 7 hari sejak login, sama dengan umur cookie. Lama sesi ini tetap (tidak ada environment variable).

- Lokal: `docker compose up -d redis`. Cek dengan `docker compose exec redis redis-cli ping`.
- API gagal start jika `REDIS_URL` kosong atau Redis tidak bisa dihubungi. Jika Redis putus saat berjalan, request yang memakai sesi dijawab 503 sampai tersambung lagi.
- Hanya mode demo di luar production, tanpa `REDIS_URL`, yang menyimpan sesi di memori.
- Development memakai HTTP dengan cookie tanpa `secure`. Production (`NODE_ENV=production`) wajib HTTPS, dan reverse proxy harus mengirim `X-Forwarded-Proto`.
- Production: Redis jangan terbuka ke publik, pakai password, dan `SESSION_SECRET` yang sama di semua instance.
- Uji manual: login, restart API, lalu buka `GET /auth/me` (tetap 200). Setelah logout harus 401.
- Test dengan Redis asli: `REDIS_URL=redis://localhost:6379 npm run test:e2e -w api`.

## Akun

Tidak ada akun atau password bawaan di database. ADMIN pertama dibuat dengan:

```bash
npm run db:create-admin
```

Kalau sudah ada ADMIN aktif, tidak ada yang diubah. Akun lain dibuat lewat menu Kelola Akun.

## Deployment awal

1. Set `NODE_ENV=production`, `DATABASE_URL`, `REDIS_URL`, `SESSION_SECRET`, `CORS_ORIGIN`, dan `API_PROXY_TARGET`.
2. `npm ci`
3. `npm run db:generate`
4. `npx prisma migrate deploy`
5. `npm run build`
6. `npm run db:create-admin`, lalu hapus `INITIAL_ADMIN_PASSWORD` dari environment.
7. Jalankan API dengan `npm run start:prod -w api` dan web dengan `npm run start -w web`.

Contoh reverse proxy HTTPS ada di [deploy/Caddyfile](deploy/Caddyfile).

Jangan jalankan `db:seed` di production. Database yang pernah di-seed versi lama masih menyimpan akun `admin`, `operator`, `pengurus`, dan `pembina` dengan password lama, jadi ganti password atau nonaktifkan akun tersebut.

`package-lock.json` saat ini mungkin tidak memuat binary Linux untuk `lightningcss` dan Tailwind. Jika build web gagal di server Linux, perbarui lockfile dari Linux.

## Pengujian

```bash
npm run db:generate
npm run build -w @cookies/shared
npm test -w api
npm run test:e2e -w api
npm test -w web
npm run lint -w web
```

## Backup dan restore

`npm run db:backup` dan `npm run db:restore` memakai PowerShell. Untuk Linux tersedia `scripts/backup-db.sh` dan `scripts/restore-db.sh`. Panduan lengkap: [docs/KEAMANAN-BACKUP.md](docs/KEAMANAN-BACKUP.md).

## Definisi stok produk

- `jumlah_diproduksi`: kemasan produk jadi.
- `jumlah_reject`: produk gagal, dicatat terpisah dan ikut dihitung dalam pemakaian bahan.
- Sisa stok = `jumlah_diproduksi` − total produk keluar.

Definisi ini mengikuti kode dan form saat ini, dan masih perlu dikonfirmasi ke pemohon.