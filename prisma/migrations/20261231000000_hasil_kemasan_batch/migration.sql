-- CreateTable
CREATE TABLE "HasilKemasanBatch" (
    "id" SERIAL NOT NULL,
    "kode_batch" TEXT NOT NULL,
    "kode_produk" TEXT NOT NULL,
    "kode_kemasan" TEXT,
    "jumlah_kemasan" INTEGER NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by" INTEGER,

    CONSTRAINT "HasilKemasanBatch_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "ProdukKeluar" ADD COLUMN "id_hasil_kemasan" INTEGER;

-- AddForeignKey
ALTER TABLE "HasilKemasanBatch" ADD CONSTRAINT "HasilKemasanBatch_kode_batch_fkey" FOREIGN KEY ("kode_batch") REFERENCES "BatchProduksi"("kode_batch") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HasilKemasanBatch" ADD CONSTRAINT "HasilKemasanBatch_kode_produk_fkey" FOREIGN KEY ("kode_produk") REFERENCES "MasterProduk"("kode_produk") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProdukKeluar" ADD CONSTRAINT "ProdukKeluar_id_hasil_kemasan_fkey" FOREIGN KEY ("id_hasil_kemasan") REFERENCES "HasilKemasanBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
