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

const masterBahanData = [
  {
    kode_bahan: 'BHN-01',
    nama_bahan: 'Tepung jagung',
    satuan: 'kg',
    stok_minimum: 10,
  },
  { kode_bahan: 'BHN-02', nama_bahan: 'Gula', satuan: 'kg', stok_minimum: 5 },
  {
    kode_bahan: 'BHN-03',
    nama_bahan: 'Margarin',
    satuan: 'kg',
    stok_minimum: 5,
  },
  { kode_bahan: 'BHN-04', nama_bahan: 'Telur', satuan: 'kg', stok_minimum: 5 },
  {
    kode_bahan: 'BHN-05',
    nama_bahan: 'Topping choco chips',
    satuan: 'kg',
    stok_minimum: 2,
  },
];

const masterKemasanData = [
  {
    kode_kemasan: 'KMS-01',
    nama_ukuran: 'Kemasan 250 g',
    satuan: 'pcs',
    stok_minimum: 100,
  },
  {
    kode_kemasan: 'KMS-02',
    nama_ukuran: 'Kemasan 500 g',
    satuan: 'pcs',
    stok_minimum: 100,
  },
];

const masterLabelData = [
  {
    kode_label: 'LBL-01',
    nama_varian: 'Label cookies jagung',
    ukuran: 'Standar',
    stok_minimum: 100,
  },
];

const masterPerlengkapanData = [
  {
    kode_perlengkapan: 'MSK-01',
    nama_perlengkapan: 'Masker',
    kategori: 'APD/higiene',
    satuan: 'pcs',
    stok_minimum: 20,
  },
  {
    kode_perlengkapan: 'BKP-01',
    nama_perlengkapan: 'Baking paper',
    kategori: 'pendukung produksi',
    satuan: 'meter',
    stok_minimum: 50,
  },
  {
    kode_perlengkapan: 'HGL-01',
    nama_perlengkapan: 'Handglove',
    kategori: 'APD/higiene',
    satuan: 'pcs',
    stok_minimum: 20,
  },
  {
    kode_perlengkapan: 'HDC-01',
    nama_perlengkapan: 'Headcap',
    kategori: 'APD/higiene',
    satuan: 'pcs',
    stok_minimum: 20,
  },
];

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

// Template default pemakaian material per 1 pcs kemasan (dapat diubah dari menu Produk)
const templateMaterialProdukData: Array<{
  kode_produk: string;
  jenis: JenisMaterial;
  kode_material: string;
  jumlah_per_pcs: number;
}> = [
  // Cookies jagung 250 g (CKJ-250)
  { kode_produk: 'CKJ-250', jenis: JenisMaterial.bahan, kode_material: 'BHN-01', jumlah_per_pcs: 0.1 },
  { kode_produk: 'CKJ-250', jenis: JenisMaterial.bahan, kode_material: 'BHN-02', jumlah_per_pcs: 0.04 },
  { kode_produk: 'CKJ-250', jenis: JenisMaterial.bahan, kode_material: 'BHN-03', jumlah_per_pcs: 0.04 },
  { kode_produk: 'CKJ-250', jenis: JenisMaterial.bahan, kode_material: 'BHN-04', jumlah_per_pcs: 0.03 },
  { kode_produk: 'CKJ-250', jenis: JenisMaterial.bahan, kode_material: 'BHN-05', jumlah_per_pcs: 0.02 },
  { kode_produk: 'CKJ-250', jenis: JenisMaterial.kemasan, kode_material: 'KMS-01', jumlah_per_pcs: 1 },
  { kode_produk: 'CKJ-250', jenis: JenisMaterial.label, kode_material: 'LBL-01', jumlah_per_pcs: 1 },
  // Cookies jagung 500 g (CKJ-500)
  { kode_produk: 'CKJ-500', jenis: JenisMaterial.bahan, kode_material: 'BHN-01', jumlah_per_pcs: 0.2 },
  { kode_produk: 'CKJ-500', jenis: JenisMaterial.bahan, kode_material: 'BHN-02', jumlah_per_pcs: 0.08 },
  { kode_produk: 'CKJ-500', jenis: JenisMaterial.bahan, kode_material: 'BHN-03', jumlah_per_pcs: 0.08 },
  { kode_produk: 'CKJ-500', jenis: JenisMaterial.bahan, kode_material: 'BHN-04', jumlah_per_pcs: 0.06 },
  { kode_produk: 'CKJ-500', jenis: JenisMaterial.bahan, kode_material: 'BHN-05', jumlah_per_pcs: 0.04 },
  { kode_produk: 'CKJ-500', jenis: JenisMaterial.kemasan, kode_material: 'KMS-02', jumlah_per_pcs: 1 },
  { kode_produk: 'CKJ-500', jenis: JenisMaterial.label, kode_material: 'LBL-01', jumlah_per_pcs: 1 },
];

// Contoh data batch produksi sesuai sheet Contoh Data (tanggal acuan: 23 Nov 2026)
const batchProduksiData = [
  {
    kode_batch: 'CKJ-261015-01',
    tanggal_produksi: utcDate(2026, 10, 15),
    kode_produk: 'CKJ-250',
    jumlah_diproduksi: 120,
    jumlah_reject: 0,
    status: 'Expired',
    pelaksana: 'KWT Dahlia Indah',
    catatan: 'Data contoh (diproduksi 120, keluar 95, sisa 25)',
  },
  {
    kode_batch: 'CKJ-261101-01',
    tanggal_produksi: utcDate(2026, 11, 1),
    kode_produk: 'CKJ-250',
    jumlah_diproduksi: 150,
    jumlah_reject: 0,
    status: 'Mendekati expired',
    pelaksana: 'KWT Dahlia Indah',
    catatan: 'Data contoh (diproduksi 150, keluar 60, sisa 90)',
  },
  {
    kode_batch: 'CKJ-261116-01',
    tanggal_produksi: utcDate(2026, 11, 16),
    kode_produk: 'CKJ-250',
    jumlah_diproduksi: 100,
    jumlah_reject: 0,
    status: 'Aman',
    pelaksana: 'KWT Dahlia Indah',
    catatan: 'Data contoh (diproduksi 100, keluar 0, sisa 100)',
  },
  {
    kode_batch: 'CKJ-261120-01',
    tanggal_produksi: utcDate(2026, 11, 20),
    kode_produk: 'CKJ-500',
    jumlah_diproduksi: 45,
    jumlah_reject: 0,
    status: 'Habis',
    pelaksana: 'KWT Dahlia Indah',
    catatan: 'Data contoh (diproduksi 45, keluar 45, sisa 0)',
  },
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

  // 2. Master Data (Bahan Baku, Kemasan, Label, Perlengkapan, Produk)
  for (const item of masterBahanData) {
    await prisma.masterBahan.upsert({
      where: { kode_bahan: item.kode_bahan },
      update: {
        nama_bahan: item.nama_bahan,
        satuan: item.satuan,
        stok_minimum: item.stok_minimum,
        deleted_at: null,
      },
      create: item,
    });
  }

  for (const item of masterKemasanData) {
    await prisma.masterKemasan.upsert({
      where: { kode_kemasan: item.kode_kemasan },
      update: {
        nama_ukuran: item.nama_ukuran,
        satuan: item.satuan,
        stok_minimum: item.stok_minimum,
        deleted_at: null,
      },
      create: item,
    });
  }

  for (const item of masterLabelData) {
    await prisma.masterLabel.upsert({
      where: { kode_label: item.kode_label },
      update: {
        nama_varian: item.nama_varian,
        ukuran: item.ukuran,
        stok_minimum: item.stok_minimum,
        deleted_at: null,
      },
      create: item,
    });
  }

  for (const item of masterPerlengkapanData) {
    await prisma.masterPerlengkapan.upsert({
      where: { kode_perlengkapan: item.kode_perlengkapan },
      update: {
        nama_perlengkapan: item.nama_perlengkapan,
        kategori: item.kategori,
        satuan: item.satuan,
        stok_minimum: item.stok_minimum,
        deleted_at: null,
      },
      create: item,
    });
  }

  const masaSimpanMap = new Map<string, number>();
  for (const produk of masterProdukData) {
    const saved = await prisma.masterProduk.upsert({
      where: { kode_produk: produk.kode_produk },
      update: {
        nama_produk: produk.nama_produk,
        masa_simpan_hari: produk.masa_simpan_hari,
        deleted_at: null,
      },
      create: produk,
    });
    masaSimpanMap.set(saved.kode_produk, saved.masa_simpan_hari);
  }

  for (const tpl of templateMaterialProdukData) {
    await prisma.templateMaterialProduk.upsert({
      where: {
        kode_produk_jenis_kode_material: {
          kode_produk: tpl.kode_produk,
          jenis: tpl.jenis,
          kode_material: tpl.kode_material,
        },
      },
      update: { jumlah_per_pcs: tpl.jumlah_per_pcs },
      create: tpl,
    });
  }

  // 3. Batch Produksi (4 batch sesuai Contoh Data: total 415 pcs)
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
        deleted_at: null,
      },
      create: {
        ...batch,
        tanggal_expired,
      },
    });
  }

  // 4. Stok Masuk Bahan Baku (50, 25, 20, 20, 10 kg)
  let tpgMasukId: number | null = null;
  if (
    (await prisma.bahanMasuk.count({ where: { kode_bahan: 'BHN-01' } })) === 0
  ) {
    const tpgMasuk = await prisma.bahanMasuk.create({
      data: {
        tanggal: utcDate(2026, 10, 10),
        kode_bahan: 'BHN-01',
        jumlah: 50,
        sumber: 'Hasil penepungan',
        no_lot: 'LOT-BHN-01',
        tgl_sangrai: utcDate(2026, 10, 9),
        catatan: 'Stok awal contoh',
        dicatat_oleh: operator.id,
      },
    });
    tpgMasukId = tpgMasuk.id;

    await prisma.bahanMasuk.createMany({
      data: [
        {
          tanggal: utcDate(2026, 10, 10),
          kode_bahan: 'BHN-02',
          jumlah: 25,
          sumber: 'Pembelian',
          catatan: 'Stok awal contoh',
          dicatat_oleh: operator.id,
        },
        {
          tanggal: utcDate(2026, 10, 12),
          kode_bahan: 'BHN-03',
          jumlah: 20,
          sumber: 'Pembelian',
          tgl_kedaluwarsa: utcDate(2027, 2, 15),
          catatan: 'Stok awal contoh',
          dicatat_oleh: operator.id,
        },
        {
          tanggal: utcDate(2026, 11, 10),
          kode_bahan: 'BHN-04',
          jumlah: 20,
          sumber: 'Pembelian',
          tgl_kedaluwarsa: utcDate(2026, 11, 30),
          catatan: 'Stok awal contoh',
          dicatat_oleh: operator.id,
        },
        {
          tanggal: utcDate(2026, 10, 12),
          kode_bahan: 'BHN-05',
          jumlah: 10,
          sumber: 'Pembelian',
          tgl_kedaluwarsa: utcDate(2027, 3, 1),
          catatan: 'Stok awal contoh',
          dicatat_oleh: operator.id,
        },
      ],
    });
  } else {
    const existingTpg = await prisma.bahanMasuk.findFirst({
      where: { kode_bahan: 'BHN-01' },
      orderBy: { id: 'asc' },
    });
    tpgMasukId = existingTpg?.id ?? null;
  }

  // 5. Stok Masuk Kemasan (500 pcs & 120 pcs)
  if ((await prisma.kemasanMasuk.count()) === 0) {
    await prisma.kemasanMasuk.createMany({
      data: [
        {
          tanggal: utcDate(2026, 10, 10),
          kode_kemasan: 'KMS-01',
          jumlah: 500,
          catatan: 'Stok awal contoh',
          dicatat_oleh: operator.id,
        },
        {
          tanggal: utcDate(2026, 10, 10),
          kode_kemasan: 'KMS-02',
          jumlah: 120,
          catatan: 'Stok awal contoh',
          dicatat_oleh: operator.id,
        },
      ],
    });
  }

  // 6. Stok Masuk Label (600 pcs)
  if ((await prisma.labelMasuk.count()) === 0) {
    await prisma.labelMasuk.createMany({
      data: [
        {
          tanggal: utcDate(2026, 10, 10),
          kode_label: 'LBL-01',
          jumlah: 600,
          catatan: 'Stok awal contoh',
          dicatat_oleh: operator.id,
        },
      ],
    });
  }

  // 7. Stok Masuk Perlengkapan (100, 200, 100, 100)
  if ((await prisma.perlengkapanMasuk.count()) === 0) {
    await prisma.perlengkapanMasuk.createMany({
      data: [
        {
          tanggal: utcDate(2026, 10, 10),
          kode_perlengkapan: 'MSK-01',
          jumlah: 100,
          catatan: 'Stok awal contoh',
          dicatat_oleh: operator.id,
        },
        {
          tanggal: utcDate(2026, 10, 10),
          kode_perlengkapan: 'BKP-01',
          jumlah: 200,
          catatan: 'Stok awal contoh',
          dicatat_oleh: operator.id,
        },
        {
          tanggal: utcDate(2026, 10, 10),
          kode_perlengkapan: 'HGL-01',
          jumlah: 100,
          catatan: 'Stok awal contoh',
          dicatat_oleh: operator.id,
        },
        {
          tanggal: utcDate(2026, 10, 10),
          kode_perlengkapan: 'HDC-01',
          jumlah: 100,
          catatan: 'Stok awal contoh',
          dicatat_oleh: operator.id,
        },
      ],
    });
  }

  // 8. Pemakaian Material per Batch (total terpakai & rusak 100% cocok dengan tabel Contoh Data)
  if (
    (await prisma.pemakaianMaterialBatch.count({
      where: { jenis: JenisMaterial.bahan },
    })) === 0
  ) {
    await prisma.pemakaianMaterialBatch.createMany({
      data: [
        // Tepung jagung: 12.5 + 10 + 10 = 32.5 kg (sisa 17.5 kg)
        {
          kode_batch: 'CKJ-261015-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-01',
          id_bahan_masuk: tpgMasukId,
          jumlah_terpakai: 12.5,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261101-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-01',
          id_bahan_masuk: tpgMasukId,
          jumlah_terpakai: 10,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261116-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-01',
          id_bahan_masuk: tpgMasukId,
          jumlah_terpakai: 10,
          jumlah_rusak: 0,
        },
        // Gula: 5 + 5 + 4 = 14.0 kg (sisa 11.0 kg)
        {
          kode_batch: 'CKJ-261015-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-02',
          jumlah_terpakai: 5,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261101-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-02',
          jumlah_terpakai: 5,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261116-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-02',
          jumlah_terpakai: 4,
          jumlah_rusak: 0,
        },
        // Margarin: 4.5 + 4 + 4 = 12.5 kg (sisa 7.5 kg)
        {
          kode_batch: 'CKJ-261015-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-03',
          jumlah_terpakai: 4.5,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261101-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-03',
          jumlah_terpakai: 4,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261116-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-03',
          jumlah_terpakai: 4,
          jumlah_rusak: 0,
        },
        // Telur: 4 + 3 + 3 = 10.0 kg (sisa 10.0 kg)
        {
          kode_batch: 'CKJ-261015-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-04',
          jumlah_terpakai: 4,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261101-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-04',
          jumlah_terpakai: 3,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261116-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-04',
          jumlah_terpakai: 3,
          jumlah_rusak: 0,
        },
        // Topping choco chips: 2.5 + 2 + 2 = 6.5 kg (sisa 3.5 kg)
        {
          kode_batch: 'CKJ-261015-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-05',
          jumlah_terpakai: 2.5,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261101-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-05',
          jumlah_terpakai: 2,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261116-01',
          jenis: JenisMaterial.bahan,
          kode_material: 'BHN-05',
          jumlah_terpakai: 2,
          jumlah_rusak: 0,
        },
      ],
    });
  }

  if (
    (await prisma.pemakaianMaterialBatch.count({
      where: { jenis: JenisMaterial.kemasan },
    })) === 0
  ) {
    await prisma.pemakaianMaterialBatch.createMany({
      data: [
        // Kemasan 250 g: terpakai 120 + 100 + 100 = 320, rusak 2 + 2 + 1 = 5 (sisa 175)
        {
          kode_batch: 'CKJ-261015-01',
          jenis: JenisMaterial.kemasan,
          kode_material: 'KMS-01',
          jumlah_terpakai: 120,
          jumlah_rusak: 2,
        },
        {
          kode_batch: 'CKJ-261101-01',
          jenis: JenisMaterial.kemasan,
          kode_material: 'KMS-01',
          jumlah_terpakai: 100,
          jumlah_rusak: 2,
        },
        {
          kode_batch: 'CKJ-261116-01',
          jenis: JenisMaterial.kemasan,
          kode_material: 'KMS-01',
          jumlah_terpakai: 100,
          jumlah_rusak: 1,
        },
        // Kemasan 500 g: terpakai 45, rusak 0 (sisa 75 -> Stok menipis)
        {
          kode_batch: 'CKJ-261120-01',
          jenis: JenisMaterial.kemasan,
          kode_material: 'KMS-02',
          jumlah_terpakai: 45,
          jumlah_rusak: 0,
        },
      ],
    });
  }

  if (
    (await prisma.pemakaianMaterialBatch.count({
      where: { jenis: JenisMaterial.label },
    })) === 0
  ) {
    await prisma.pemakaianMaterialBatch.createMany({
      data: [
        // Label cookies jagung: terpakai 120 + 100 + 100 = 320, rusak 4 + 3 + 3 = 10 (sisa 270)
        {
          kode_batch: 'CKJ-261015-01',
          jenis: JenisMaterial.label,
          kode_material: 'LBL-01',
          jumlah_terpakai: 120,
          jumlah_rusak: 4,
        },
        {
          kode_batch: 'CKJ-261101-01',
          jenis: JenisMaterial.label,
          kode_material: 'LBL-01',
          jumlah_terpakai: 100,
          jumlah_rusak: 3,
        },
        {
          kode_batch: 'CKJ-261116-01',
          jenis: JenisMaterial.label,
          kode_material: 'LBL-01',
          jumlah_terpakai: 100,
          jumlah_rusak: 3,
        },
      ],
    });
  }

  if (
    (await prisma.pemakaianMaterialBatch.count({
      where: { jenis: JenisMaterial.perlengkapan },
    })) === 0
  ) {
    await prisma.pemakaianMaterialBatch.createMany({
      data: [
        // Masker: terpakai 60, rusak 0 (sisa 40)
        {
          kode_batch: 'CKJ-261015-01',
          jenis: JenisMaterial.perlengkapan,
          kode_material: 'MSK-01',
          jumlah_terpakai: 20,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261101-01',
          jenis: JenisMaterial.perlengkapan,
          kode_material: 'MSK-01',
          jumlah_terpakai: 20,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261116-01',
          jenis: JenisMaterial.perlengkapan,
          kode_material: 'MSK-01',
          jumlah_terpakai: 20,
          jumlah_rusak: 0,
        },
        // Baking paper: terpakai 120, rusak 5 (sisa 75)
        {
          kode_batch: 'CKJ-261015-01',
          jenis: JenisMaterial.perlengkapan,
          kode_material: 'BKP-01',
          jumlah_terpakai: 40,
          jumlah_rusak: 2,
        },
        {
          kode_batch: 'CKJ-261101-01',
          jenis: JenisMaterial.perlengkapan,
          kode_material: 'BKP-01',
          jumlah_terpakai: 40,
          jumlah_rusak: 2,
        },
        {
          kode_batch: 'CKJ-261116-01',
          jenis: JenisMaterial.perlengkapan,
          kode_material: 'BKP-01',
          jumlah_terpakai: 40,
          jumlah_rusak: 1,
        },
        // Handglove: terpakai 85, rusak 0 (sisa 15 -> Stok menipis)
        {
          kode_batch: 'CKJ-261015-01',
          jenis: JenisMaterial.perlengkapan,
          kode_material: 'HGL-01',
          jumlah_terpakai: 30,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261101-01',
          jenis: JenisMaterial.perlengkapan,
          kode_material: 'HGL-01',
          jumlah_terpakai: 30,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261116-01',
          jenis: JenisMaterial.perlengkapan,
          kode_material: 'HGL-01',
          jumlah_terpakai: 25,
          jumlah_rusak: 0,
        },
        // Headcap: terpakai 60, rusak 0 (sisa 40)
        {
          kode_batch: 'CKJ-261015-01',
          jenis: JenisMaterial.perlengkapan,
          kode_material: 'HDC-01',
          jumlah_terpakai: 20,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261101-01',
          jenis: JenisMaterial.perlengkapan,
          kode_material: 'HDC-01',
          jumlah_terpakai: 20,
          jumlah_rusak: 0,
        },
        {
          kode_batch: 'CKJ-261116-01',
          jenis: JenisMaterial.perlengkapan,
          kode_material: 'HDC-01',
          jumlah_terpakai: 20,
          jumlah_rusak: 0,
        },
      ],
    });
  }

  // 9. Produk Keluar (total 95 + 60 + 0 + 45 = 200 pcs, sisa total 215 pcs)
  if ((await prisma.produkKeluar.count()) === 0) {
    const keluar = [
      ['CKJ-261015-01', 2026, 10, 20, 80, 'penjualan'],
      ['CKJ-261015-01', 2026, 10, 25, 10, 'sampel'],
      ['CKJ-261015-01', 2026, 11, 5, 5, 'hibah'],
      ['CKJ-261101-01', 2026, 11, 10, 50, 'penjualan'],
      ['CKJ-261101-01', 2026, 11, 12, 10, 'sampel'],
      ['CKJ-261120-01', 2026, 11, 22, 45, 'penjualan'],
    ] as const;

    await prisma.produkKeluar.createMany({
      data: keluar.map(([kode_batch, y, m, d, jumlah, tujuan]) => ({
        kode_batch,
        tanggal: utcDate(y, m, d),
        jumlah,
        tujuan,
        dicatat_oleh: operator.id,
      })),
    });
  }

  console.log(
    `Seed selesai: ${defaultUsers.length} Pengguna, ${masterBahanData.length} MasterBahan, ${masterKemasanData.length} MasterKemasan, ${masterLabelData.length} MasterLabel, ${masterPerlengkapanData.length} MasterPerlengkapan, ${masterProdukData.length} MasterProduk, dan ${batchProduksiData.length} BatchProduksi.`,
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
