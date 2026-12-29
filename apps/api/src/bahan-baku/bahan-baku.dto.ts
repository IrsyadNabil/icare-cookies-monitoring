import type { StockStatus } from '../common/stock-rules';

export type UserRole = 'ADMIN' | 'OPERATOR' | 'PENGURUS' | 'PEMBINA';

export type ExpiryStatus = 'aman' | 'mendekati' | 'kedaluwarsa' | 'tidak_ada';

export type BahanDisplayStatus = StockStatus;

export interface CreateMasterBahanDto {
  kode_bahan: string;
  nama_bahan: string;
  satuan: string;
  stok_minimum: number;
}

export interface UpdateMasterBahanDto {
  nama_bahan?: string;
  satuan?: string;
  stok_minimum?: number;
}

export interface CreateBahanMasukDto {
  tanggal?: string;
  kode_bahan: string;
  jumlah: number;
  sumber: string;
  no_lot?: string;
  tgl_sangrai?: string;
  tgl_kedaluwarsa?: string;
  catatan?: string;
  dicatat_oleh?: number;
}

export interface CreatePenyesuaianBahanDto {
  tanggal?: string;
  kode_bahan: string;
  selisih: number;
  alasan: string;
  buang_kedaluwarsa?: boolean;
  dicatat_oleh?: number;
}

export interface BahanMasukRecord {
  id: number;
  tanggal: string;
  kode_bahan: string;
  nama_bahan?: string;
  satuan?: string;
  jumlah: number;
  sumber: string;
  no_lot?: string | null;
  tgl_sangrai?: string | null;
  tgl_kedaluwarsa?: string | null;
  catatan?: string | null;
  dicatat_oleh: number;
}

export interface PenyesuaianBahanRecord {
  id: number;
  tanggal: string;
  jenis_item: 'bahan';
  kode_item: string;
  nama_bahan?: string;
  satuan?: string;
  selisih: number;
  alasan: string;
  dicatat_oleh: number;
  nama_pencatat?: string;
}

export interface FefoLotAllocation {
  id_masuk: number;
  tanggal_masuk: string;
  sumber: string;
  no_lot: string | null;
  tgl_sangrai: string | null;
  tgl_kedaluwarsa: string | null;
  jumlah_awal: number;
  perkiraan_sisa: number;
  sisa_hari: number | null;
  expiry_status: ExpiryStatus;
}

export interface BahanMonitoringItem {
  kode_bahan: string;
  nama_bahan: string;
  satuan: string;
  stok_minimum: number;
  total_masuk: number;
  total_terpakai: number;
  total_rusak: number;
  total_penyesuaian: number;
  sisa: number;
  stok_kedaluwarsa: number;
  stok_layak_pakai: number;
  jumlah_lot_kedaluwarsa: number;
  expired_expiries: string[];
  status: BahanDisplayStatus;
  nearest_expiry: string | null;
  nearest_expiry_days: number | null;
  expiry_status: ExpiryStatus;
  last_masuk: BahanMasukRecord | null;
  last_penyesuaian: PenyesuaianBahanRecord | null;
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

export interface BahanLogRecord {
  id: number;
  waktu: string;
  pengguna: number;
  nama_pengguna?: string;
  peran_pengguna?: UserRole;
  aksi: string;
  data_lama: Record<string, unknown> | null;
  data_baru: Record<string, unknown> | null;
}