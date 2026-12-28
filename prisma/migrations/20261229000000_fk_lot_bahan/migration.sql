-- Kosongkan lot yang menunjuk ke data yang tidak ada, supaya foreign key bisa dibuat
UPDATE "PemakaianMaterialBatch" SET "id_bahan_masuk" = NULL
WHERE "id_bahan_masuk" IS NOT NULL
  AND "id_bahan_masuk" NOT IN (SELECT "id" FROM "BahanMasuk");

ALTER TABLE "PemakaianMaterialBatch" DROP CONSTRAINT IF EXISTS "PemakaianMaterialBatch_id_bahan_masuk_fkey";
ALTER TABLE "PemakaianMaterialBatch" ADD CONSTRAINT "PemakaianMaterialBatch_id_bahan_masuk_fkey"
  FOREIGN KEY ("id_bahan_masuk") REFERENCES "BahanMasuk"("id") ON DELETE SET NULL ON UPDATE CASCADE;
