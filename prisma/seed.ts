import { JenisMaterial, Peran, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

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

const masterPerlengkapanData = [
  { kode_perlengkapan: 'MSK-01', nama_perlengkapan: 'Masker', kategori: 'APD/higiene', satuan: 'pcs', stok_minimum: 20 },
  { kode_perlengkapan: 'BKP-01', nama_perlengkapan: 'Baking paper', kategori: 'pendukung produksi', satuan: 'meter', stok_minimum: 50 },
  { kode_perlengkapan: 'HGL-01', nama_perlengkapan: 'Handglove', kategori: 'APD/higiene', satuan: 'pcs', stok_minimum: 20 },
  { kode_perlengkapan: 'HDC-01', nama_perlengkapan: 'Headcap', kategori: 'APD/higiene', satuan: 'pcs', stok_minimum: 20 },
];

async function main() {
  // 1. Pengguna default untuk keempat peran sesuai Masterplan
  const defaultUsers = [
    {
      nama: 'Admin Aplikasi',
      username: 'admin',
      plainPassword: 'admin123',
      peran: Peran.ADMIN,
    },
    {
      nama: 'Operator KWT',
      username: 'operator',
      plainPassword: 'operator123',
      peran: Peran.OPERATOR,
    },
    {
      nama: 'Pengurus Koperasi',
      username: 'pengurus',
      plainPassword: 'pengurus123',
      peran: Peran.PENGURUS,
    },
    {
      nama: 'Pembina ICARE BRMP',
      username: 'pembina',
      plainPassword: 'pembina123',
      peran: Peran.PEMBINA,
    },
  ];

  let operator: { id: number } | null = null;

  for (const account of defaultUsers) {
    const existing = await prisma.pengguna.findUnique({
      where: { username: account.username },
    });
    const passwordHash = await bcrypt.hash(account.plainPassword, 12);

    const saved = await prisma.pengguna.upsert({
      where: { username: account.username },
      update:
        existing && !existing.password_hash.startsWith('$2')
          ? { password_hash: passwordHash }
          : {},
      create: {
        nama: account.nama,
        username: account.username,
        password_hash: passwordHash,
        peran: account.peran,
        status_aktif: true,
      },
    });

    if (account.username === 'operator') {
      operator = saved;
    }
  }

  if (!operator) {
    throw new Error('Akun operator gagal dibuat.');
  }

  // 2. Master Produk & Batch Produksi (Akmal)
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

  // 3. Master Perlengkapan (Selgy)
  for (const item of masterPerlengkapanData) {
    await prisma.masterPerlengkapan.upsert({
      where: { kode_perlengkapan: item.kode_perlengkapan },
      update: item,
      create: item,
    });
  }

  // 4. Transaksi awal Perlengkapan & Produk Keluar (hanya jika belum ada)
  const existingPerlengkapanMasuk = await prisma.perlengkapanMasuk.count();
  if (existingPerlengkapanMasuk === 0) {
    await prisma.perlengkapanMasuk.createMany({
      data: [
        { tanggal: utcDate(2026, 10, 10), kode_perlengkapan: 'MSK-01', jumlah: 100, catatan: 'Stok awal contoh', dicatat_oleh: operator.id },
        { tanggal: utcDate(2026, 10, 10), kode_perlengkapan: 'BKP-01', jumlah: 200, catatan: 'Stok awal contoh', dicatat_oleh: operator.id },
        { tanggal: utcDate(2026, 10, 10), kode_perlengkapan: 'HGL-01', jumlah: 100, catatan: 'Stok awal contoh', dicatat_oleh: operator.id },
        { tanggal: utcDate(2026, 10, 10), kode_perlengkapan: 'HDC-01', jumlah: 100, catatan: 'Stok awal contoh', dicatat_oleh: operator.id },
      ],
    });
  }

  const existingPemakaianPerlengkapan = await prisma.pemakaianMaterialBatch.count({
    where: { jenis: JenisMaterial.perlengkapan },
  });
  if (existingPemakaianPerlengkapan === 0) {
    await prisma.pemakaianMaterialBatch.createMany({
      data: [
        { kode_batch: 'CKJ-261015-01', jenis: JenisMaterial.perlengkapan, kode_material: 'MSK-01', jumlah_terpakai: 20, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261101-01', jenis: JenisMaterial.perlengkapan, kode_material: 'MSK-01', jumlah_terpakai: 20, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261116-01', jenis: JenisMaterial.perlengkapan, kode_material: 'MSK-01', jumlah_terpakai: 20, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261015-01', jenis: JenisMaterial.perlengkapan, kode_material: 'BKP-01', jumlah_terpakai: 40, jumlah_rusak: 2 },
        { kode_batch: 'CKJ-261101-01', jenis: JenisMaterial.perlengkapan, kode_material: 'BKP-01', jumlah_terpakai: 40, jumlah_rusak: 2 },
        { kode_batch: 'CKJ-261116-01', jenis: JenisMaterial.perlengkapan, kode_material: 'BKP-01', jumlah_terpakai: 40, jumlah_rusak: 1 },
        { kode_batch: 'CKJ-261015-01', jenis: JenisMaterial.perlengkapan, kode_material: 'HGL-01', jumlah_terpakai: 30, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261101-01', jenis: JenisMaterial.perlengkapan, kode_material: 'HGL-01', jumlah_terpakai: 30, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261116-01', jenis: JenisMaterial.perlengkapan, kode_material: 'HGL-01', jumlah_terpakai: 25, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261015-01', jenis: JenisMaterial.perlengkapan, kode_material: 'HDC-01', jumlah_terpakai: 20, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261101-01', jenis: JenisMaterial.perlengkapan, kode_material: 'HDC-01', jumlah_terpakai: 20, jumlah_rusak: 0 },
        { kode_batch: 'CKJ-261116-01', jenis: JenisMaterial.perlengkapan, kode_material: 'HDC-01', jumlah_terpakai: 20, jumlah_rusak: 0 },
      ],
    });
  }

  // 5. Produk Keluar (rincian tujuan batch selain CKJ-261101-01 adalah asumsi; total sesuai Contoh Data)
  if ((await prisma.produkKeluar.count()) === 0) {
    const keluar = [
      ['CKJ-261015-01', 2026, 9, 20, 80, 'penjualan'],
      ['CKJ-261015-01', 2026, 9, 25, 10, 'sampel'],
      ['CKJ-261015-01', 2026, 10, 5, 5, 'hibah'],
      ['CKJ-261101-01', 2026, 10, 10, 50, 'penjualan'],
      ['CKJ-261101-01', 2026, 10, 12, 10, 'sampel'],
      ['CKJ-261120-01', 2026, 10, 22, 45, 'penjualan'],
    ] as const;
    await prisma.produkKeluar.createMany({
      data: keluar.map(([kode_batch, y, m, d, jumlah, tujuan]) => ({
        kode_batch, tanggal: utcDate(y, m, d), jumlah, tujuan, dicatat_oleh: operator.id,
      })),
    });
  }

  // 6. Master & stok awal Bahan Baku
  const masterBahanData = [
    { kode_bahan: 'TPG-01', nama_bahan: 'Tepung jagung', satuan: 'kg', stok_minimum: 10 },
    { kode_bahan: 'GLA-01', nama_bahan: 'Gula', satuan: 'kg', stok_minimum: 5 },
    { kode_bahan: 'MRG-01', nama_bahan: 'Margarin', satuan: 'kg', stok_minimum: 5 },
    { kode_bahan: 'TLR-01', nama_bahan: 'Telur', satuan: 'kg', stok_minimum: 5 },
    { kode_bahan: 'CHP-01', nama_bahan: 'Topping choco chips', satuan: 'kg', stok_minimum: 2 },
  ];
  for (const item of masterBahanData) {
    await prisma.masterBahan.upsert({
      where: { kode_bahan: item.kode_bahan },
      update: {},
      create: item,
    });
  }

  if ((await prisma.bahanMasuk.count()) === 0) {
    const stokAwal = [
      { kode_bahan: 'TPG-01', tanggal: utcDate(2026, 10, 10), jumlah: 50, sumber: 'Hasil penepungan' },
      { kode_bahan: 'GLA-01', tanggal: utcDate(2026, 10, 10), jumlah: 25, sumber: 'Pembelian' },
      { kode_bahan: 'MRG-01', tanggal: utcDate(2026, 10, 12), jumlah: 20, sumber: 'Pembelian', tgl_kedaluwarsa: utcDate(2027, 2, 15) },
      { kode_bahan: 'TLR-01', tanggal: utcDate(2026, 11, 10), jumlah: 20, sumber: 'Pembelian', tgl_kedaluwarsa: utcDate(2026, 11, 30) },
      { kode_bahan: 'CHP-01', tanggal: utcDate(2026, 10, 12), jumlah: 10, sumber: 'Pembelian', tgl_kedaluwarsa: utcDate(2027, 3, 1) },
    ];
    await prisma.bahanMasuk.createMany({
      data: stokAwal.map((r) => ({ ...r, dicatat_oleh: operator.id })),
    });
  }

  console.log(
    `Seed selesai: ${defaultUsers.length} Pengguna, ${masterProdukData.length} MasterProduk, ${batchProduksiData.length} BatchProduksi, dan ${masterPerlengkapanData.length} MasterPerlengkapan.`,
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
