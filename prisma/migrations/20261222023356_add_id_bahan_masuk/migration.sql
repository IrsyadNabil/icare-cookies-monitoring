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

    CONSTRAINT "BahanMasuk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterKemasan" (
    "kode_kemasan" TEXT NOT NULL,
    "nama_ukuran" TEXT NOT NULL,
    "satuan" TEXT NOT NULL,
    "stok_minimum" DECIMAL(12,2) NOT NULL,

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

    CONSTRAINT "KemasanMasuk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterLabel" (
    "kode_label" TEXT NOT NULL,
    "nama_varian" TEXT NOT NULL,
    "ukuran" TEXT NOT NULL,
    "stok_minimum" DECIMAL(12,2) NOT NULL,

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

    CONSTRAINT "LabelMasuk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterPerlengkapan" (
    "kode_perlengkapan" TEXT NOT NULL,
    "nama_perlengkapan" TEXT NOT NULL,
    "kategori" TEXT NOT NULL,
    "satuan" TEXT NOT NULL,
    "stok_minimum" DECIMAL(12,2) NOT NULL,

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

    CONSTRAINT "PerlengkapanMasuk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterProduk" (
    "kode_produk" TEXT NOT NULL,
    "nama_produk" TEXT NOT NULL,
    "masa_simpan_hari" INTEGER NOT NULL,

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

-- AlterTable
ALTER TABLE "MasterBahan" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

ALTER TABLE "BahanMasuk" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

ALTER TABLE "MasterKemasan" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

ALTER TABLE "KemasanMasuk" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

ALTER TABLE "MasterLabel" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

ALTER TABLE "LabelMasuk" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

ALTER TABLE "MasterPerlengkapan" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

ALTER TABLE "PerlengkapanMasuk" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

ALTER TABLE "MasterProduk" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

ALTER TABLE "BatchProduksi" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

ALTER TABLE "PemakaianMaterialBatch" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

ALTER TABLE "ProdukKeluar" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

ALTER TABLE "PenyesuaianStok" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

ALTER TABLE "Pengguna" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by" INTEGER;

