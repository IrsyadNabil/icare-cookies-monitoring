import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function utcDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

const DEFAULT_MASA_SIMPAN_HARI = 30;

const masterProdukData = [
  {
    kode_produk: 'CKJ-250',
    nama_produk: 'Cookies jagung 250 g',
    masa_simpan_hari: DEFAULT_MASA_SIMPAN_HARI,
  },
  {
    kode_produk: 'CKJ-500',
    nama_produk: 'Cookies jagung 500 g',
    masa_simpan_hari: DEFAULT_MASA_SIMPAN_HARI,
  },
];

// Contoh data batch produksi dari docs/requirement.md (tanggal acuan: 2026-11-23)
const batchProduksiData = [
  {
    kode_batch: 'CKJ-261015-01',
    tanggal_produksi: utcDate(2026, 10, 15),
    kode_produk: 'CKJ-250',
    jumlah_diproduksi: 120,
    jumlah_reject: 0,
    status: 'Expired',
    pelaksana: 'KWT Dahlia Indah',
    catatan: 'Data awal contoh (keluar 95, sisa 25 per 2026-11-23)',
  },
  {
    kode_batch: 'CKJ-261101-01',
    tanggal_produksi: utcDate(2026, 11, 1),
    kode_produk: 'CKJ-250',
    jumlah_diproduksi: 150,
    jumlah_reject: 0,
    status: 'Mendekati expired',
    pelaksana: 'KWT Dahlia Indah',
    catatan: 'Data awal contoh (keluar 60, sisa 90 per 2026-11-23)',
  },
  {
    kode_batch: 'CKJ-261116-01',
    tanggal_produksi: utcDate(2026, 11, 16),
    kode_produk: 'CKJ-250',
    jumlah_diproduksi: 100,
    jumlah_reject: 0,
    status: 'Aman',
    pelaksana: 'KWT Dahlia Indah',
    catatan: 'Data awal contoh (keluar 0, sisa 100 per 2026-11-23)',
  },
  {
    kode_batch: 'CKJ-261120-01',
    tanggal_produksi: utcDate(2026, 11, 20),
    kode_produk: 'CKJ-500',
    jumlah_diproduksi: 45,
    jumlah_reject: 0,
    status: 'Habis',
    pelaksana: 'KWT Dahlia Indah',
    catatan: 'Data awal contoh (keluar 45, sisa 0 per 2026-11-23)',
  },
];

async function main() {
  const masaSimpanMap = new Map<string, number>();

  for (const produk of masterProdukData) {
    const saved = await prisma.masterProduk.upsert({
      where: { kode_produk: produk.kode_produk },
      update: {
        nama_produk: produk.nama_produk,
        masa_simpan_hari: produk.masa_simpan_hari,
      },
      create: produk,
    });
    masaSimpanMap.set(saved.kode_produk, saved.masa_simpan_hari);
  }

  for (const batch of batchProduksiData) {
    const masaSimpan =
      masaSimpanMap.get(batch.kode_produk) ?? DEFAULT_MASA_SIMPAN_HARI;
    const tanggal_expired = addDays(batch.tanggal_produksi, masaSimpan);

    await prisma.batchProduksi.upsert({
      where: { kode_batch: batch.kode_batch },
      update: {
        tanggal_produksi: batch.tanggal_produksi,
        kode_produk: batch.kode_produk,
        jumlah_diproduksi: batch.jumlah_diproduksi,
        jumlah_reject: batch.jumlah_reject,
        tanggal_expired,
        status: batch.status,
        pelaksana: batch.pelaksana,
        catatan: batch.catatan,
      },
      create: {
        ...batch,
        tanggal_expired,
      },
    });
  }

  console.log(
    `Seed selesai: ${masterProdukData.length} MasterProduk dan ${batchProduksiData.length} BatchProduksi.`,
  );
}

main()
  .catch((error) => {
    console.error('Seed gagal:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
