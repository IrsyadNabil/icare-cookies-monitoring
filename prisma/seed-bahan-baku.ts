import { JenisMaterial, Peran, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function utcDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

async function main() {
  // 1. Pastikan pengguna demo untuk 4 peran tersedia
  const usersToSeed = [
    {
      nama: 'Budi Santoso',
      username: 'admin',
      password_hash: 'demo-hash-admin',
      peran: Peran.ADMIN,
    },
    {
      nama: 'Siti Aminah',
      username: 'operator',
      password_hash: 'demo-hash-operator',
      peran: Peran.OPERATOR,
    },
    {
      nama: 'Dewi Lestari',
      username: 'pengurus',
      password_hash: 'demo-hash-pengurus',
      peran: Peran.PENGURUS,
    },
    {
      nama: 'Vitra Maya',
      username: 'pembina',
      password_hash: 'demo-hash-pembina',
      peran: Peran.PEMBINA,
    },
  ];

  const userMap = new Map<string, number>();
  for (const u of usersToSeed) {
    const saved = await prisma.pengguna.upsert({
      where: { username: u.username },
      update: { nama: u.nama, peran: u.peran },
      create: u,
    });
    userMap.set(u.username, saved.id);
  }

  const operatorId = userMap.get('operator') ?? 2;
  const pengurusId = userMap.get('pengurus') ?? 3;

  // 2. Pastikan MasterProduk & BatchProduksi tersedia untuk relasi PemakaianMaterialBatch
  await prisma.masterProduk.upsert({
    where: { kode_produk: 'CKJ-250' },
    update: {},
    create: {
      kode_produk: 'CKJ-250',
      nama_produk: 'Cookies jagung 250 g',
      masa_simpan_hari: 30,
    },
  });

  const batchSeed = [
    {
      kode_batch: 'CKJ-261015-01',
      tanggal_produksi: utcDate(2026, 10, 15),
      kode_produk: 'CKJ-250',
      jumlah_diproduksi: 120,
      jumlah_reject: 0,
      tanggal_expired: utcDate(2026, 11, 14),
      status: 'Expired',
      pelaksana: 'KWT Dahlia Indah',
      catatan: 'Data awal contoh (keluar 95, sisa 25)',
    },
    {
      kode_batch: 'CKJ-261101-01',
      tanggal_produksi: utcDate(2026, 11, 1),
      kode_produk: 'CKJ-250',
      jumlah_diproduksi: 150,
      jumlah_reject: 0,
      tanggal_expired: utcDate(2026, 12, 1),
      status: 'Mendekati expired',
      pelaksana: 'KWT Dahlia Indah',
      catatan: 'Data awal contoh (keluar 60, sisa 90)',
    },
    {
      kode_batch: 'CKJ-261116-01',
      tanggal_produksi: utcDate(2026, 11, 16),
      kode_produk: 'CKJ-250',
      jumlah_diproduksi: 100,
      jumlah_reject: 0,
      tanggal_expired: utcDate(2026, 12, 16),
      status: 'Aman',
      pelaksana: 'KWT Dahlia Indah',
      catatan: 'Data awal contoh (keluar 0, sisa 100)',
    },
  ];

  for (const b of batchSeed) {
    await prisma.batchProduksi.upsert({
      where: { kode_batch: b.kode_batch },
      update: {},
      create: b,
    });
  }

  // 3. Master Bahan Baku (5 item Contoh Data)
  const masterBahanData = [
    { kode_bahan: 'TPG-01', nama_bahan: 'Tepung jagung', satuan: 'kg', stok_minimum: 10 },
    { kode_bahan: 'GLA-01', nama_bahan: 'Gula', satuan: 'kg', stok_minimum: 5 },
    { kode_bahan: 'MRG-01', nama_bahan: 'Margarin', satuan: 'kg', stok_minimum: 5 },
    { kode_bahan: 'TLR-01', nama_bahan: 'Telur', satuan: 'kg', stok_minimum: 5 },
    { kode_bahan: 'CHP-01', nama_bahan: 'Topping choco chips', satuan: 'kg', stok_minimum: 2 },
  ];

  for (const m of masterBahanData) {
    await prisma.masterBahan.upsert({
      where: { kode_bahan: m.kode_bahan },
      update: {
        nama_bahan: m.nama_bahan,
        satuan: m.satuan,
        stok_minimum: m.stok_minimum,
      },
      create: m,
    });
  }

  // 4. Bahan Masuk awal (hanya jika tabel BahanMasuk masih kosong)
  if ((await prisma.bahanMasuk.count()) === 0) {
    await prisma.bahanMasuk.createMany({
      data: [
        {
          tanggal: utcDate(2026, 10, 10),
          kode_bahan: 'TPG-01',
          jumlah: 35,
          sumber: 'Hasil penepungan KWT Dahlia',
          no_lot: 'LOT-TPG-01 / Rak 1',
          tgl_sangrai: utcDate(2026, 10, 9),
          tgl_kedaluwarsa: utcDate(2027, 3, 14),
          catatan: 'Batch penepungan awal untuk produksi cookies Oktober.',
          dicatat_oleh: operatorId,
        },
        {
          tanggal: utcDate(2026, 12, 20),
          kode_bahan: 'TPG-01',
          jumlah: 15,
          sumber: 'Penggilingan KWT Dahlia',
          no_lot: 'LOT-24A / Rak 2',
          tgl_sangrai: utcDate(2026, 12, 19),
          tgl_kedaluwarsa: utcDate(2027, 5, 20),
          catatan: 'Kualitas tepung halus, kadar air aman, kemasan karung rapat.',
          dicatat_oleh: pengurusId,
        },
        {
          tanggal: utcDate(2026, 10, 10),
          kode_bahan: 'GLA-01',
          jumlah: 25,
          sumber: 'Pembelian Toko Sumber Makmur',
          no_lot: 'RAK-B1',
          tgl_kedaluwarsa: utcDate(2027, 8, 20),
          catatan: 'Gula pasir putih bersih, karung 25 kg.',
          dicatat_oleh: operatorId,
        },
        {
          tanggal: utcDate(2026, 10, 12),
          kode_bahan: 'MRG-01',
          jumlah: 20,
          sumber: 'Pembelian Grosir Pasuruan',
          no_lot: 'LOT-MRG-02 / Rak Chiller',
          tgl_kedaluwarsa: utcDate(2027, 2, 15),
          catatan: 'Kemasan karton tersegel baik.',
          dicatat_oleh: operatorId,
        },
        {
          tanggal: utcDate(2026, 12, 15),
          kode_bahan: 'TLR-01',
          jumlah: 20,
          sumber: 'Pembelian Peternak Mitra Pasuruan',
          no_lot: 'RAK-TLR-01',
          tgl_kedaluwarsa: utcDate(2026, 12, 28),
          catatan: 'Telur ayam ras segar, prioritaskan pemakaian lebih dulu (FEFO).',
          dicatat_oleh: operatorId,
        },
        {
          tanggal: utcDate(2026, 10, 12),
          kode_bahan: 'CHP-01',
          jumlah: 10,
          sumber: 'Pembelian TBK Jaya Abadi',
          no_lot: 'LOT-CHP-09 / Rak 3',
          tgl_kedaluwarsa: utcDate(2027, 1, 18),
          catatan: 'Choco chips tahan panggang kemasan 1 kg x 10.',
          dicatat_oleh: operatorId,
        },
      ],
    });
  }

  // 5. Pemakaian Bahan per Batch (hanya jika belum ada data pemakaian jenis bahan)
  if (
    (await prisma.pemakaianMaterialBatch.count({
      where: { jenis: JenisMaterial.bahan },
    })) === 0
  ) {
    await prisma.pemakaianMaterialBatch.createMany({
      data: [
        { kode_batch: 'CKJ-261015-01', jenis: JenisMaterial.bahan, kode_material: 'TPG-01', jumlah_terpakai: 12.5, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261101-01', jenis: JenisMaterial.bahan, kode_material: 'TPG-01', jumlah_terpakai: 10, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261116-01', jenis: JenisMaterial.bahan, kode_material: 'TPG-01', jumlah_terpakai: 10, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261015-01', jenis: JenisMaterial.bahan, kode_material: 'GLA-01', jumlah_terpakai: 14, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261015-01', jenis: JenisMaterial.bahan, kode_material: 'MRG-01', jumlah_terpakai: 12.5, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261015-01', jenis: JenisMaterial.bahan, kode_material: 'TLR-01', jumlah_terpakai: 10, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261015-01', jenis: JenisMaterial.bahan, kode_material: 'CHP-01', jumlah_terpakai: 6.5, jumlah_rusak: 0 },
      ],
    });
  }

  // 6. Contoh Penyesuaian Stok awal (hanya jika belum ada penyesuaian jenis bahan)
  if (
    (await prisma.penyesuaianStok.count({
      where: { jenis_item: JenisMaterial.bahan },
    })) === 0
  ) {
    await prisma.penyesuaianStok.create({
      data: {
        tanggal: utcDate(2026, 12, 21),
        jenis_item: JenisMaterial.bahan,
        kode_item: 'TPG-01',
        selisih: 0,
        alasan: 'Hitung ulang rutin — sesuai fisik timbangan gudang',
        dicatat_oleh: pengurusId,
      },
    });
    await prisma.logAktivitas.create({
      data: {
        pengguna: pengurusId,
        aksi: 'PENYESUAIAN_STOK',
        data_lama: { kode_item: 'TPG-01', sisa: 17.5 },
        data_baru: {
          kode_item: 'TPG-01',
          selisih: 0,
          sisa: 17.5,
          alasan: 'Hitung ulang rutin — sesuai fisik timbangan gudang',
        },
      },
    });
  }

  console.log('Seed Bahan Baku PostgreSQL selesai.');
}

main()
  .catch((err) => {
    console.error('Seed Bahan Baku gagal:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
