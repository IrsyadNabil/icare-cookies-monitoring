-- Skema database ICARE Monitoring Cookies Jagung (PostgreSQL)
-- Dibuat dari prisma/migrations. File ini hanya untuk melihat atau membuat tabel lewat pgAdmin.
-- Cara utama tetap: npx prisma migrate deploy
--
-- Jalankan di database yang MASIH KOSONG (Query Tool di pgAdmin).
-- Sesudahnya tandai migrasi sebagai sudah diterapkan, supaya Prisma tidak membuat ulang:
--   npx prisma migrate resolve --applied 20261222023356_add_id_bahan_masuk
--   npx prisma migrate resolve --applied 20261224000000_soft_delete
--   npx prisma migrate resolve --applied 20261229000000_fk_lot_bahan

BEGIN;

-- ===== 20261222023356_add_id_bahan_masuk =====
-- CreateEnum
CREATE TYPE "Peran" AS ENUM ('ADMIN', 'OPERATOR', 'PENGURUS', 'PEMBINA');

-- CreateEnum
CREATE TYPE "JenisMaterial" AS ENUM ('bahan', 'kemasan', 'label', 'perlengkapan');

-- CreateTable
CREATE TABLE "MasterBahan" (
    "kode_bahan" TEXT NOT NULL,
    "nama_bahan" TEXT NOT NULL,
    "satuan" TEXT NOT NULL,
    "stok_minimum" DECIMAL(12,2) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "MasterBahan_pkey" PRIMARY KEY ("kode_bahan")
);

-- CreateTable
CREATE TABLE "BahanMasuk" (
    "id" SERIAL NOT NULL,
    "tanggal" DATE NOT NULL,
    "kode_bahan" TEXT NOT NULL,
    "jumlah" DECIMAL(12,2) NOT NULL,
    "sumber" TEXT NOT NULL,
    "no_lot" TEXT,
    "tgl_sangrai" DATE,
    "tgl_kedaluwarsa" DATE,
    "catatan" TEXT,
    "dicatat_oleh" INTEGER NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "BahanMasuk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterKemasan" (
    "kode_kemasan" TEXT NOT NULL,
    "nama_ukuran" TEXT NOT NULL,
    "satuan" TEXT NOT NULL,
    "stok_minimum" DECIMAL(12,2) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "MasterKemasan_pkey" PRIMARY KEY ("kode_kemasan")
);

-- CreateTable
CREATE TABLE "KemasanMasuk" (
    "id" SERIAL NOT NULL,
    "tanggal" DATE NOT NULL,
    "kode_kemasan" TEXT NOT NULL,
    "jumlah" DECIMAL(12,2) NOT NULL,
    "catatan" TEXT,
    "dicatat_oleh" INTEGER NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "KemasanMasuk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterLabel" (
    "kode_label" TEXT NOT NULL,
    "nama_varian" TEXT NOT NULL,
    "ukuran" TEXT NOT NULL,
    "stok_minimum" DECIMAL(12,2) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "MasterLabel_pkey" PRIMARY KEY ("kode_label")
);

-- CreateTable
CREATE TABLE "LabelMasuk" (
    "id" SERIAL NOT NULL,
    "tanggal" DATE NOT NULL,
    "kode_label" TEXT NOT NULL,
    "jumlah" DECIMAL(12,2) NOT NULL,
    "catatan" TEXT,
    "dicatat_oleh" INTEGER NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "LabelMasuk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterPerlengkapan" (
    "kode_perlengkapan" TEXT NOT NULL,
    "nama_perlengkapan" TEXT NOT NULL,
    "kategori" TEXT NOT NULL,
    "satuan" TEXT NOT NULL,
    "stok_minimum" DECIMAL(12,2) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "MasterPerlengkapan_pkey" PRIMARY KEY ("kode_perlengkapan")
);

-- CreateTable
CREATE TABLE "PerlengkapanMasuk" (
    "id" SERIAL NOT NULL,
    "tanggal" DATE NOT NULL,
    "kode_perlengkapan" TEXT NOT NULL,
    "jumlah" DECIMAL(12,2) NOT NULL,
    "catatan" TEXT,
    "dicatat_oleh" INTEGER NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "PerlengkapanMasuk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterProduk" (
    "kode_produk" TEXT NOT NULL,
    "nama_produk" TEXT NOT NULL,
    "masa_simpan_hari" INTEGER NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "MasterProduk_pkey" PRIMARY KEY ("kode_produk")
);

-- CreateTable
CREATE TABLE "BatchProduksi" (
    "kode_batch" TEXT NOT NULL,
    "tanggal_produksi" DATE NOT NULL,
    "kode_produk" TEXT NOT NULL,
    "jumlah_diproduksi" INTEGER NOT NULL,
    "jumlah_reject" INTEGER NOT NULL DEFAULT 0,
    "tanggal_expired" DATE NOT NULL,
    "status" TEXT NOT NULL,
    "pelaksana" TEXT NOT NULL,
    "catatan" TEXT,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "BatchProduksi_pkey" PRIMARY KEY ("kode_batch")
);

-- CreateTable
CREATE TABLE "PemakaianMaterialBatch" (
    "id" SERIAL NOT NULL,
    "kode_batch" TEXT NOT NULL,
    "jenis" "JenisMaterial" NOT NULL,
    "kode_material" TEXT NOT NULL,
    "id_bahan_masuk" INTEGER,
    "jumlah_terpakai" DECIMAL(12,2) NOT NULL,
    "jumlah_rusak" DECIMAL(12,2) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "PemakaianMaterialBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProdukKeluar" (
    "id" SERIAL NOT NULL,
    "tanggal" DATE NOT NULL,
    "kode_batch" TEXT NOT NULL,
    "jumlah" INTEGER NOT NULL,
    "tujuan" TEXT NOT NULL,
    "keterangan" TEXT,
    "dicatat_oleh" INTEGER NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "ProdukKeluar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PenyesuaianStok" (
    "id" SERIAL NOT NULL,
    "tanggal" DATE NOT NULL,
    "jenis_item" "JenisMaterial" NOT NULL,
    "kode_item" TEXT NOT NULL,
    "selisih" DECIMAL(12,2) NOT NULL,
    "alasan" TEXT NOT NULL,
    "dicatat_oleh" INTEGER NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "PenyesuaianStok_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pengguna" (
    "id" SERIAL NOT NULL,
    "nama" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "peran" "Peran" NOT NULL,
    "status_aktif" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "Pengguna_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LogAktivitas" (
    "id" SERIAL NOT NULL,
    "waktu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pengguna" INTEGER NOT NULL,
    "aksi" TEXT NOT NULL,
    "data_lama" JSONB,
    "data_baru" JSONB,

    CONSTRAINT "LogAktivitas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Pengguna_username_key" ON "Pengguna"("username");

-- AddForeignKey
ALTER TABLE "BahanMasuk" ADD CONSTRAINT "BahanMasuk_kode_bahan_fkey" FOREIGN KEY ("kode_bahan") REFERENCES "MasterBahan"("kode_bahan") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KemasanMasuk" ADD CONSTRAINT "KemasanMasuk_kode_kemasan_fkey" FOREIGN KEY ("kode_kemasan") REFERENCES "MasterKemasan"("kode_kemasan") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabelMasuk" ADD CONSTRAINT "LabelMasuk_kode_label_fkey" FOREIGN KEY ("kode_label") REFERENCES "MasterLabel"("kode_label") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerlengkapanMasuk" ADD CONSTRAINT "PerlengkapanMasuk_kode_perlengkapan_fkey" FOREIGN KEY ("kode_perlengkapan") REFERENCES "MasterPerlengkapan"("kode_perlengkapan") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BatchProduksi" ADD CONSTRAINT "BatchProduksi_kode_produk_fkey" FOREIGN KEY ("kode_produk") REFERENCES "MasterProduk"("kode_produk") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PemakaianMaterialBatch" ADD CONSTRAINT "PemakaianMaterialBatch_kode_batch_fkey" FOREIGN KEY ("kode_batch") REFERENCES "BatchProduksi"("kode_batch") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProdukKeluar" ADD CONSTRAINT "ProdukKeluar_kode_batch_fkey" FOREIGN KEY ("kode_batch") REFERENCES "BatchProduksi"("kode_batch") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "PemakaianMaterialBatch" ADD CONSTRAINT "PemakaianMaterialBatch_id_bahan_masuk_fkey"
  FOREIGN KEY ("id_bahan_masuk") REFERENCES "BahanMasuk"("id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;