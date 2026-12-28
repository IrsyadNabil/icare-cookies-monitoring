import { Injectable } from '@nestjs/common';
import type { PeranType } from '@cookies/shared';
import * as bcrypt from 'bcryptjs';

export interface DemoPengguna {
  id: number;
  nama: string;
  username: string;
  password_hash: string;
  peran: PeranType;
  status_aktif: boolean;
  deleted_at?: string | null;
  deleted_by?: number | null;
}

export interface DemoLogAktivitas {
  id: number;
  waktu: string;
  pengguna: number;
  aksi: string;
  data_lama?: Record<string, unknown> | null;
  data_baru?: Record<string, unknown> | null;
}

export interface DemoMasterBahan {
  kode_bahan: string;
  nama_bahan: string;
  satuan: string;
  stok_minimum: number;
}

export interface DemoBahanMasuk {
  id: number;
  tanggal: string;
  kode_bahan: string;
  jumlah: number;
  sumber: string;
  no_lot?: string | null;
  tgl_sangrai?: string | null;
  tgl_kedaluwarsa?: string | null;
  catatan?: string | null;
  dicatat_oleh: number;
}

export interface DemoMasterKemasan {
  kode_kemasan: string;
  nama_ukuran: string;
  satuan: string;
  stok_minimum: number;
}

export interface DemoMasterLabel {
  kode_label: string;
  nama_varian: string;
  ukuran: string;
  stok_minimum: number;
}

export interface DemoMasterPerlengkapan {
  kode_perlengkapan: string;
  nama_perlengkapan: string;
  kategori: string;
  satuan: string;
  stok_minimum: number;
}

export interface DemoPerlengkapanMasuk {
  id: number;
  tanggal: string;
  kode_perlengkapan: string;
  jumlah: number;
  catatan?: string | null;
  dicatat_oleh: number;
}

export interface DemoPemakaianMaterial {
  id: number;
  kode_batch: string;
  jenis: 'bahan' | 'kemasan' | 'label' | 'perlengkapan';
  kode_material: string;
  id_bahan_masuk?: number | null;
  jumlah_terpakai: number;
  jumlah_rusak: number;
}

export interface DemoPenyesuaianStok {
  id: number;
  tanggal: string;
  jenis_item: 'bahan' | 'kemasan' | 'label' | 'perlengkapan';
  kode_item: string;
  selisih: number;
  alasan: string;
  dicatat_oleh: number;
}

export interface DemoProdukKeluar {
  id: number;
  tanggal: string;
  kode_batch: string;
  jumlah: number;
  tujuan: string;
  keterangan?: string | null;
  dicatat_oleh: number;
}

export interface DemoBatch {
  kode_batch: string;
  tanggal_produksi: string;
  kode_produk: string;
  nama_produk: string;
  jumlah_diproduksi: number;
  jumlah_reject: number;
  jumlah_keluar: number;
  tanggal_expired: string;
  pelaksana: string;
  catatan?: string | null;
}

/**
 * In-memory store seeded with exact Contoh Data from the Masterplan/Excel.
 * Automatically used only when DATABASE_URL is not configured yet so Selgy
 * can test the full UI + API locally before provisioning cloud PostgreSQL.
 */
@Injectable()
export class DemoStore {
  pengguna: DemoPengguna[] = [
    {
      id: 1,
      nama: 'Admin Aplikasi',
      username: 'admin',
      password_hash: bcrypt.hashSync('admin123', 8),
      peran: 'ADMIN',
      status_aktif: true,
    },
    {
      id: 2,
      nama: 'Operator KWT',
      username: 'operator',
      password_hash: bcrypt.hashSync('operator123', 8),
      peran: 'OPERATOR',
      status_aktif: true,
    },
    {
      id: 3,
      nama: 'Pengurus Koperasi',
      username: 'pengurus',
      password_hash: bcrypt.hashSync('pengurus123', 8),
      peran: 'PENGURUS',
      status_aktif: true,
    },
    {
      id: 4,
      nama: 'Pembina ICARE BRMP',
      username: 'pembina',
      password_hash: bcrypt.hashSync('pembina123', 8),
      peran: 'PEMBINA',
      status_aktif: true,
    },
  ];

  logAktivitas: DemoLogAktivitas[] = [];

  masterBahan: DemoMasterBahan[] = [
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
    {
      kode_bahan: 'BHN-04',
      nama_bahan: 'Telur',
      satuan: 'kg',
      stok_minimum: 5,
    },
    {
      kode_bahan: 'BHN-05',
      nama_bahan: 'Topping choco chips',
      satuan: 'kg',
      stok_minimum: 2,
    },
  ];

  bahanMasuk: DemoBahanMasuk[] = [
    {
      id: 1,
      tanggal: '2026-10-10',
      kode_bahan: 'BHN-01',
      jumlah: 50,
      sumber: 'Hasil penepungan',
      no_lot: 'LOT-BHN-01',
      tgl_sangrai: '2026-10-09',
      catatan: 'Stok awal',
      dicatat_oleh: 2,
    },
    {
      id: 2,
      tanggal: '2026-10-10',
      kode_bahan: 'BHN-02',
      jumlah: 25,
      sumber: 'Pembelian',
      catatan: 'Stok awal',
      dicatat_oleh: 2,
    },
    {
      id: 3,
      tanggal: '2026-10-12',
      kode_bahan: 'BHN-03',
      jumlah: 20,
      sumber: 'Pembelian',
      tgl_kedaluwarsa: '2027-02-15',
      catatan: 'Stok awal',
      dicatat_oleh: 2,
    },
    {
      id: 4,
      tanggal: '2026-11-10',
      kode_bahan: 'BHN-04',
      jumlah: 20,
      sumber: 'Pembelian',
      tgl_kedaluwarsa: '2026-11-30',
      catatan: 'Mendekati kedaluwarsa',
      dicatat_oleh: 2,
    },
    {
      id: 5,
      tanggal: '2026-10-12',
      kode_bahan: 'BHN-05',
      jumlah: 10,
      sumber: 'Pembelian',
      tgl_kedaluwarsa: '2027-03-01',
      catatan: 'Stok awal',
      dicatat_oleh: 2,
    },
  ];

  masterKemasan: DemoMasterKemasan[] = [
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

  kemasanMasuk = [
    { id: 1, tanggal: '2026-10-10', kode_kemasan: 'KMS-01', jumlah: 500 },
    { id: 2, tanggal: '2026-10-10', kode_kemasan: 'KMS-02', jumlah: 120 },
  ];

  masterLabel: DemoMasterLabel[] = [
    {
      kode_label: 'LBL-01',
      nama_varian: 'Label cookies jagung',
      ukuran: 'Standar',
      stok_minimum: 100,
    },
  ];

  labelMasuk = [
    { id: 1, tanggal: '2026-10-10', kode_label: 'LBL-01', jumlah: 600 },
  ];

  masterPerlengkapan: DemoMasterPerlengkapan[] = [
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

  perlengkapanMasuk: DemoPerlengkapanMasuk[] = [
    {
      id: 1,
      tanggal: '2026-10-10',
      kode_perlengkapan: 'MSK-01',
      jumlah: 100,
      catatan: 'Pembelian awal',
      dicatat_oleh: 2,
    },
    {
      id: 2,
      tanggal: '2026-10-10',
      kode_perlengkapan: 'BKP-01',
      jumlah: 200,
      catatan: 'Roll baking paper',
      dicatat_oleh: 2,
    },
    {
      id: 3,
      tanggal: '2026-10-10',
      kode_perlengkapan: 'HGL-01',
      jumlah: 100,
      catatan: 'Sarung tangan pangan',
      dicatat_oleh: 2,
    },
    {
      id: 4,
      tanggal: '2026-10-10',
      kode_perlengkapan: 'HDC-01',
      jumlah: 100,
      catatan: 'Penutup kepala KWT',
      dicatat_oleh: 2,
    },
  ];

  pemakaianMaterial: DemoPemakaianMaterial[] = [
    {
      id: 1,
      kode_batch: 'CKJ-261015-01',
      jenis: 'bahan',
      kode_material: 'BHN-01',
      id_bahan_masuk: 1,
      jumlah_terpakai: 12.5,
      jumlah_rusak: 0,
    },
    {
      id: 2,
      kode_batch: 'CKJ-261101-01',
      jenis: 'bahan',
      kode_material: 'BHN-01',
      id_bahan_masuk: 1,
      jumlah_terpakai: 10,
      jumlah_rusak: 0,
    },
    {
      id: 3,
      kode_batch: 'CKJ-261116-01',
      jenis: 'bahan',
      kode_material: 'BHN-01',
      id_bahan_masuk: 1,
      jumlah_terpakai: 10,
      jumlah_rusak: 0,
    },
    {
      id: 4,
      kode_batch: 'CKJ-261015-01',
      jenis: 'bahan',
      kode_material: 'BHN-02',
      id_bahan_masuk: 2,
      jumlah_terpakai: 14,
      jumlah_rusak: 0,
    },
    {
      id: 5,
      kode_batch: 'CKJ-261015-01',
      jenis: 'bahan',
      kode_material: 'BHN-03',
      id_bahan_masuk: 3,
      jumlah_terpakai: 12.5,
      jumlah_rusak: 0,
    },
    {
      id: 6,
      kode_batch: 'CKJ-261015-01',
      jenis: 'bahan',
      kode_material: 'BHN-04',
      id_bahan_masuk: 4,
      jumlah_terpakai: 10,
      jumlah_rusak: 0,
    },
    {
      id: 7,
      kode_batch: 'CKJ-261015-01',
      jenis: 'bahan',
      kode_material: 'BHN-05',
      id_bahan_masuk: 5,
      jumlah_terpakai: 6.5,
      jumlah_rusak: 0,
    },
    {
      id: 8,
      kode_batch: 'CKJ-261015-01',
      jenis: 'kemasan',
      kode_material: 'KMS-01',
      jumlah_terpakai: 120,
      jumlah_rusak: 2,
    },
    {
      id: 9,
      kode_batch: 'CKJ-261101-01',
      jenis: 'kemasan',
      kode_material: 'KMS-01',
      jumlah_terpakai: 100,
      jumlah_rusak: 2,
    },
    {
      id: 10,
      kode_batch: 'CKJ-261116-01',
      jenis: 'kemasan',
      kode_material: 'KMS-01',
      jumlah_terpakai: 100,
      jumlah_rusak: 1,
    },
    {
      id: 11,
      kode_batch: 'CKJ-261120-01',
      jenis: 'kemasan',
      kode_material: 'KMS-02',
      jumlah_terpakai: 45,
      jumlah_rusak: 0,
    },
    {
      id: 12,
      kode_batch: 'CKJ-261015-01',
      jenis: 'label',
      kode_material: 'LBL-01',
      jumlah_terpakai: 120,
      jumlah_rusak: 4,
    },
    {
      id: 13,
      kode_batch: 'CKJ-261101-01',
      jenis: 'label',
      kode_material: 'LBL-01',
      jumlah_terpakai: 100,
      jumlah_rusak: 3,
    },
    {
      id: 14,
      kode_batch: 'CKJ-261116-01',
      jenis: 'label',
      kode_material: 'LBL-01',
      jumlah_terpakai: 100,
      jumlah_rusak: 3,
    },
    {
      id: 15,
      kode_batch: 'CKJ-261015-01',
      jenis: 'perlengkapan',
      kode_material: 'MSK-01',
      jumlah_terpakai: 20,
      jumlah_rusak: 0,
    },
    {
      id: 16,
      kode_batch: 'CKJ-261101-01',
      jenis: 'perlengkapan',
      kode_material: 'MSK-01',
      jumlah_terpakai: 20,
      jumlah_rusak: 0,
    },
    {
      id: 17,
      kode_batch: 'CKJ-261116-01',
      jenis: 'perlengkapan',
      kode_material: 'MSK-01',
      jumlah_terpakai: 20,
      jumlah_rusak: 0,
    },
    {
      id: 18,
      kode_batch: 'CKJ-261015-01',
      jenis: 'perlengkapan',
      kode_material: 'BKP-01',
      jumlah_terpakai: 40,
      jumlah_rusak: 2,
    },
    {
      id: 19,
      kode_batch: 'CKJ-261101-01',
      jenis: 'perlengkapan',
      kode_material: 'BKP-01',
      jumlah_terpakai: 40,
      jumlah_rusak: 2,
    },
    {
      id: 20,
      kode_batch: 'CKJ-261116-01',
      jenis: 'perlengkapan',
      kode_material: 'BKP-01',
      jumlah_terpakai: 40,
      jumlah_rusak: 1,
    },
    {
      id: 21,
      kode_batch: 'CKJ-261015-01',
      jenis: 'perlengkapan',
      kode_material: 'HGL-01',
      jumlah_terpakai: 30,
      jumlah_rusak: 0,
    },
    {
      id: 22,
      kode_batch: 'CKJ-261101-01',
      jenis: 'perlengkapan',
      kode_material: 'HGL-01',
      jumlah_terpakai: 30,
      jumlah_rusak: 0,
    },
    {
      id: 23,
      kode_batch: 'CKJ-261116-01',
      jenis: 'perlengkapan',
      kode_material: 'HGL-01',
      jumlah_terpakai: 25,
      jumlah_rusak: 0,
    },
    {
      id: 24,
      kode_batch: 'CKJ-261015-01',
      jenis: 'perlengkapan',
      kode_material: 'HDC-01',
      jumlah_terpakai: 20,
      jumlah_rusak: 0,
    },
    {
      id: 25,
      kode_batch: 'CKJ-261101-01',
      jenis: 'perlengkapan',
      kode_material: 'HDC-01',
      jumlah_terpakai: 20,
      jumlah_rusak: 0,
    },
    {
      id: 26,
      kode_batch: 'CKJ-261116-01',
      jenis: 'perlengkapan',
      kode_material: 'HDC-01',
      jumlah_terpakai: 20,
      jumlah_rusak: 0,
    },
  ];

  penyesuaianStok: DemoPenyesuaianStok[] = [];

  batches: DemoBatch[] = [
    {
      kode_batch: 'CKJ-261015-01',
      tanggal_produksi: '2026-10-15',
      kode_produk: 'CKJ-250',
      nama_produk: 'Cookies jagung 250 g',
      jumlah_diproduksi: 120,
      jumlah_reject: 0,
      jumlah_keluar: 95,
      tanggal_expired: '2026-11-14',
      pelaksana: 'KWT Dahlia Indah',
      catatan: 'Data awal contoh (keluar 95, sisa 25 per 2026-11-23)',
    },
    {
      kode_batch: 'CKJ-261101-01',
      tanggal_produksi: '2026-11-01',
      kode_produk: 'CKJ-250',
      nama_produk: 'Cookies jagung 250 g',
      jumlah_diproduksi: 150,
      jumlah_reject: 0,
      jumlah_keluar: 60,
      tanggal_expired: '2026-12-01',
      pelaksana: 'KWT Dahlia Indah',
      catatan: 'Data awal contoh (keluar 60, sisa 90 per 2026-11-23)',
    },
    {
      kode_batch: 'CKJ-261116-01',
      tanggal_produksi: '2026-11-16',
      kode_produk: 'CKJ-250',
      nama_produk: 'Cookies jagung 250 g',
      jumlah_diproduksi: 100,
      jumlah_reject: 0,
      jumlah_keluar: 0,
      tanggal_expired: '2026-12-16',
      pelaksana: 'KWT Dahlia Indah',
      catatan: 'Data awal contoh (keluar 0, sisa 100 per 2026-11-23)',
    },
    {
      kode_batch: 'CKJ-261120-01',
      tanggal_produksi: '2026-11-20',
      kode_produk: 'CKJ-500',
      nama_produk: 'Cookies jagung 500 g',
      jumlah_diproduksi: 45,
      jumlah_reject: 0,
      jumlah_keluar: 45,
      tanggal_expired: '2026-12-20',
      pelaksana: 'KWT Dahlia Indah',
      catatan: 'Data awal contoh (keluar 45, sisa 0 per 2026-11-23)',
    },
  ];

  // Rincian tujuan hanya diketahui Excel untuk CKJ-261101-01 (penjualan 50, sampel 10);
  // rincian batch lain adalah asumsi agar totalnya sama dengan Contoh Data.
  produkKeluar: DemoProdukKeluar[] = [
    {
      id: 1,
      tanggal: '2026-10-20',
      kode_batch: 'CKJ-261015-01',
      jumlah: 80,
      tujuan: 'penjualan',
      keterangan: null,
      dicatat_oleh: 2,
    },
    {
      id: 2,
      tanggal: '2026-10-25',
      kode_batch: 'CKJ-261015-01',
      jumlah: 10,
      tujuan: 'sampel',
      keterangan: null,
      dicatat_oleh: 2,
    },
    {
      id: 3,
      tanggal: '2026-11-05',
      kode_batch: 'CKJ-261015-01',
      jumlah: 5,
      tujuan: 'hibah',
      keterangan: null,
      dicatat_oleh: 2,
    },
    {
      id: 4,
      tanggal: '2026-11-10',
      kode_batch: 'CKJ-261101-01',
      jumlah: 50,
      tujuan: 'penjualan',
      keterangan: null,
      dicatat_oleh: 2,
    },
    {
      id: 5,
      tanggal: '2026-11-12',
      kode_batch: 'CKJ-261101-01',
      jumlah: 10,
      tujuan: 'sampel',
      keterangan: null,
      dicatat_oleh: 2,
    },
    {
      id: 6,
      tanggal: '2026-11-22',
      kode_batch: 'CKJ-261120-01',
      jumlah: 45,
      tujuan: 'penjualan',
      keterangan: null,
      dicatat_oleh: 2,
    },
  ];

  nextKeluarId = 7;
  nextMasukId = 5;
  nextPenyesuaianId = 1;
  nextLogId = 1;
}
