-- CreateTable
CREATE TABLE "TemplateMaterialProduk" (
    "id" SERIAL NOT NULL,
    "kode_produk" TEXT NOT NULL,
    "jenis" "JenisMaterial" NOT NULL,
    "kode_material" TEXT NOT NULL,
    "jumlah_per_pcs" DECIMAL(12,4) NOT NULL,

    CONSTRAINT "TemplateMaterialProduk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TemplateMaterialProduk_kode_produk_jenis_kode_material_key" ON "TemplateMaterialProduk"("kode_produk", "jenis", "kode_material");

-- AddForeignKey
ALTER TABLE "TemplateMaterialProduk" ADD CONSTRAINT "TemplateMaterialProduk_kode_produk_fkey" FOREIGN KEY ("kode_produk") REFERENCES "MasterProduk"("kode_produk") ON DELETE CASCADE ON UPDATE CASCADE;
