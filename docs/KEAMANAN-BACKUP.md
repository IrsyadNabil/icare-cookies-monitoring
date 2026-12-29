# Keamanan, Hak Akses, Backup & HTTPS (N-02)

Dokumen ini merangkum implementasi kebutuhan **N-02 (Keamanan & backup)** sesuai Masterplan.

## 1. Keamanan Autentikasi & Hak Akses Server
- **Kata sandi**: disimpan dalam bentuk hash `bcrypt` (12 salt rounds) di kolom `Pengguna.password_hash`.
- **Sesi**: Passport Local + `express-session` dengan cookie `icare.sid` bertipe `httpOnly`, `sameSite: 'lax'`, dan `secure: true` di production. Sesi disimpan di Redis, berlaku 7 hari sejak login.
- **Pembatasan percobaan login**: `LoginThrottlerGuard` membatasi maksimal 10 percobaan login per menit per IP pada `POST /auth/login`.
- **Pemeriksaan peran di server**: seluruh controller bisnis dilindungi `AuthenticatedGuard` + `RolesGuard`:
  - `GET /dashboard`, `GET /dashboard/notifications`: semua peran yang login.
  - `GET /batches*`, `GET /products*`, `GET /perlengkapan*`, `GET /outflows*`, `GET /kemasan-label/*`: semua peran yang login.
  - `POST /batches`, `PATCH /batches/:kode_batch/hasil`, `POST /outflows`, `POST /perlengkapan/masuk`, `POST /kemasan-label/receipts`: `ADMIN`, `OPERATOR`, `PENGURUS` (`PEMBINA` ditolak `403`).
  - `POST /perlengkapan/penyesuaian`, `POST /kemasan-label/adjustments`: `ADMIN`, `PENGURUS`.
  - `POST/PATCH /products*`, `POST/PATCH /perlengkapan/master*`, `POST /kemasan-label/master/*`: `ADMIN`.
  - `GET /reports/*`: `ADMIN`, `PENGURUS`, `PEMBINA` (`OPERATOR` ditolak `403`), termasuk `GET /reports/jejak/:kode`.

## 2. Backup & Uji Pemulihan (Restore) Database

### Windows (pengembangan / server lokal)
```powershell
# Backup manual ke folder backups/ (otomatis retensi 14 hari)
npm run db:backup

# Uji restore dari file backup
powershell -ExecutionPolicy Bypass -File scripts/restore-db.ps1 -BackupFile backups/cookies-YYYYMMDD-HHMMSS.sql
```

### Linux VPS (jadwal harian via cron + salinan luar server)
```bash
chmod +x scripts/backup-db.sh scripts/restore-db.sh

# Contoh cron harian pukul 02.00 WIB (crontab -e):
0 2 * * * cd /srv/icare-cookies-monitoring && ./scripts/backup-db.sh /var/backups/icare >> /var/log/icare-backup.log 2>&1
```
Untuk memenuhi syarat **disimpan di luar server**, tambahkan sinkronisasi ke penyimpanan eksternal (mis. `rclone copy /var/backups/icare gdrive:icare-db-backups/` atau bucket S3) setelah `backup-db.sh` selesai.

## 3. HTTPS saat Deploy
File template [deploy/Caddyfile](../deploy/Caddyfile) menyediakan terminasi HTTPS otomatis (Let's Encrypt) beserta header keamanan (`Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`). Saat deploy produksi, pastikan environment API menyetel:
- `NODE_ENV=production` (mengaktifkan `trust proxy` dan `cookie.secure = true`)
- `SESSION_SECRET` acak minimal 32 karakter
- `CORS_ORIGIN=https://<domain-aplikasi>`
