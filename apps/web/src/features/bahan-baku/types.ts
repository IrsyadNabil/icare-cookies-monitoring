export type Peran = 'ADMIN' | 'OPERATOR' | 'PENGURUS' | 'PEMBINA';

export type StockStatus = 'Aman' | 'Stok menipis' | 'Habis';

export type ExpiryStatus = 'aman' | 'mendekati' | 'kedaluwarsa' | 'tidak_ada';

export interface PenggunaDemo {
  id: number;
  nama: string;
  inisial: string;
  username: string;
  peran: Peran;
  labelPeran: string;
  deskripsiAkses: string;
}

export interface MasterBahan {
  kode_bahan: string;
  nama_bahan: string;
  satuan: string;
  stok_minimum: number;
}

export interface BahanMasuk {
  id: number;
  tanggal: string; // YYYY-MM-DD
  kode_bahan: string;
  jumlah: number;
  sumber: string;
  no_lot?: string | null;
  tgl_sangrai?: string | null;
  tgl_kedaluwarsa?: string | null;
  catatan?: string | null;
  dicatat_oleh: number;
  nama_pencatat?: string;
}

export interface PemakaianBahanBatch {
  id: number;
  kode_batch: string;
  tanggal_produksi: string;
  nama_produk: string;
  kode_material: string;
  id_bahan_masuk?: number | null;
  jumlah_terpakai: number;
  jumlah_rusak: number;
}

export interface PenyesuaianStok {
  id: number;
  tanggal: string; // YYYY-MM-DD
  jenis_item: 'bahan';
  kode_item: string;
  selisih: number;
  alasan: string;
  dicatat_oleh: number;
  nama_pencatat?: string;
}

export interface LogAktivitas {
  id: number;
  waktu: string; // ISO string
  pengguna: number;
  nama_pengguna: string;
  peran_pengguna?: Peran;
  aksi: string;
  keterangan: string;
  data_lama?: Record<string, unknown> | null;
  data_baru?: Record<string, unknown> | null;
}

export interface FefoLotAllocation {
  id_masuk: number;
  tanggal_masuk: string;
  sumber: string;
  no_lot?: string | null;
  tgl_sangrai?: string | null;
  tgl_kedaluwarsa?: string | null;
  jumlah_awal: number;
  perkiraan_sisa: number;
  sisa_hari: number | null;
  expiry_status: ExpiryStatus;
}

export interface BahanSummaryRow {
  kode_bahan: string;
  nama_bahan: string;
  satuan: string;
  stok_minimum: number;
  total_masuk: number;
  total_terpakai: number;
  total_rusak: number;
  total_penyesuaian: number;
  sisa: number;
  status: StockStatus;
  nearest_expiry: string | null;
  nearest_expiry_days: number | null;
  expiry_status: ExpiryStatus;
  last_masuk: BahanMasuk | null;
  last_penyesuaian: PenyesuaianStok | null;
  fefo_lots: FefoLotAllocation[];
}

export interface BahanNotification {
  id: string;
  kode_bahan: string;
  nama_bahan: string;
  level: 'kritis' | 'peringatan';
  kategori: 'habis' | 'stok_menipis' | 'bahan_kedaluwarsa';
  judul: string;
  pesan: string;
}
