import { apiFetch } from './api-client';
import { getApiBaseUrl } from './env';

export type StockStatus = 'Aman' | 'Stok menipis' | 'Habis';
export type BatchStatus = 'Habis' | 'Expired' | 'Mendekati expired' | 'Aman';

export interface MaterialSummaryRow {
  kode: string;
  nama: string;
  satuan: string;
  kategori?: string;
  ukuran?: string;
  total_masuk: number;
  total_terpakai: number;
  total_rusak: number;
  total_penyesuaian: number;
  sisa: number;
  stok_minimum: number;
  status: StockStatus;
}

export interface PerlengkapanMonitoringItem {
  kode_perlengkapan: string;
  nama_perlengkapan: string;
  kategori: string;
  satuan: string;
  stok_minimum: number;
  total_masuk: number;
  total_terpakai: number;
  total_rusak: number;
  total_penyesuaian: number;
  sisa: number;
  status: StockStatus;
}

export interface BatchSummaryRow {
  kode_batch: string;
  tanggal_produksi: string;
  kode_produk: string;
  nama_produk: string;
  jumlah_diproduksi: number;
  jumlah_reject: number;
  jumlah_keluar: number;
  sisa: number;
  tanggal_expired: string;
  sisa_hari: number;
  status: BatchStatus;
  pelaksana: string;
  hasil_kemasan?: Array<{
    id: number;
    kode_produk: string;
    nama_produk: string;
    jumlah_kemasan: number;
    jumlah_keluar: number;
    sisa: number;
  }>;
}

export interface BahanExpiryWarning {
  id_masuk: number;
  kode_bahan: string;
  nama_bahan: string;
  tanggal_kedaluwarsa: string;
  sisa_hari: number;
  jumlah: number;
  satuan: string;
  status: 'Expired' | 'Mendekati kedaluwarsa';
}

export interface InAppNotification {
  id: string;
  level: 'kritis' | 'peringatan';
  kategori:
    | 'batch_expired'
    | 'batch_mendekati_expired'
    | 'stok_menipis'
    | 'bahan_kedaluwarsa';
  judul: string;
  pesan: string;
  targetPath: string;
  tanggal?: string;
}

export interface DashboardResponse {
  meta: {
    mode: 'demo' | 'database';
    referenceDate: string;
    warningDays: number;
  };
  ringkasan: {
    totalItemStokMenipis: number;
    totalBatchAktif: number;
    totalBatchMendekatiExpired: number;
    totalBatchExpired: number;
    totalSisaProduk: number;
    totalNotifikasi: number;
    distribusiBatch?: {
      aman: number;
      mendekatiExpired: number;
      expired: number;
      habis: number;
    };
  };
  bahanBaku: MaterialSummaryRow[];
  kemasan: MaterialSummaryRow[];
  label: MaterialSummaryRow[];
  perlengkapan: PerlengkapanMonitoringItem[];
  produkBatch: BatchSummaryRow[];
  daftarProduk: Array<{ kode_produk: string; nama_produk: string }>;
  peringatan: {
    batchExpired: BatchSummaryRow[];
    batchMendekatiExpired: BatchSummaryRow[];
    stokMenipis: Array<{
      jenis: string;
      kode: string;
      nama: string;
      sisa: number;
      stok_minimum: number;
      satuan: string;
      status: StockStatus;
    }>;
    bahanMendekatiKedaluwarsa: BahanExpiryWarning[];
  };
  notifications: InAppNotification[];
}

export interface PerlengkapanMasterRow {
  kode_perlengkapan: string;
  nama_perlengkapan: string;
  kategori: string;
  satuan: string;
  stok_minimum: number;
}

export interface PerlengkapanMonitoringResponse {
  mode: 'demo' | 'database';
  summary: {
    totalJenis: number;
    stokMenipis: number;
    stokHabis: number;
    stokAman: number;
  };
  items: PerlengkapanMonitoringItem[];
}

export interface PerlengkapanMasukRow {
  id: number;
  tanggal: string;
  kode_perlengkapan: string;
  nama_perlengkapan: string;
  satuan: string;
  jumlah: number;
  catatan?: string | null;
}

export interface PenyesuaianPerlengkapanRow {
  id: number;
  tanggal: string;
  kode_item: string;
  nama_perlengkapan: string;
  satuan: string;
  selisih: number;
  alasan: string;
}

export interface RiwayatPemakaianRow {
  id: number;
  kode_batch: string;
  tanggal_produksi: string;
  kode_perlengkapan: string;
  nama_perlengkapan: string;
  satuan: string;
  jumlah_terpakai: number;
  jumlah_rusak: number;
}

export interface PerlengkapanLogRow {
  id: number;
  waktu: string;
  pengguna: number;
  nama_pengguna: string;
  peran_pengguna: string | null;
  aksi: string;
  data_lama: Record<string, unknown> | null;
  data_baru: Record<string, unknown> | null;
}

function request<T>(path: string, init?: RequestInit): Promise<T> {
  return apiFetch<T>(path, init);
}

export function fetchDashboard(params?: {
  status?: string;
  produk?: string;
  kategoriPerlengkapan?: string;
}): Promise<DashboardResponse> {
  const qs = new URLSearchParams();
  if (params?.status && params.status !== 'semua') qs.set('status', params.status);
  if (params?.produk && params.produk !== 'semua') qs.set('produk', params.produk);
  if (params?.kategoriPerlengkapan && params.kategoriPerlengkapan !== 'semua') {
    qs.set('kategoriPerlengkapan', params.kategoriPerlengkapan);
  }
  const query = qs.toString();
  return request<DashboardResponse>(`/dashboard${query ? `?${query}` : ''}`);
}

export function fetchNotifications(): Promise<{
  total: number;
  kritis: number;
  peringatan: number;
  items: InAppNotification[];
}> {
  return request('/dashboard/notifications');
}

export function fetchPerlengkapan(params?: {
  kategori?: string;
  search?: string;
}): Promise<PerlengkapanMonitoringResponse> {
  const qs = new URLSearchParams();
  if (params?.kategori && params.kategori !== 'semua') qs.set('kategori', params.kategori);
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const query = qs.toString();
  return request<PerlengkapanMonitoringResponse>(
    `/perlengkapan${query ? `?${query}` : ''}`,
  );
}

export function fetchPerlengkapanMaster(): Promise<PerlengkapanMasterRow[]> {
  return request('/perlengkapan/master');
}

export function fetchPerlengkapanMasuk(): Promise<PerlengkapanMasukRow[]> {
  return request('/perlengkapan/masuk');
}

export function fetchPerlengkapanPenyesuaian(): Promise<PenyesuaianPerlengkapanRow[]> {
  return request('/perlengkapan/penyesuaian');
}

export function fetchPerlengkapanPemakaian(): Promise<RiwayatPemakaianRow[]> {
  return request('/perlengkapan/riwayat-pemakaian');
}

export function fetchPerlengkapanLogs(): Promise<PerlengkapanLogRow[]> {
  return request('/perlengkapan/logs');
}

export function createPerlengkapanMasuk(payload: {
  tanggal: string;
  kode_perlengkapan: string;
  jumlah: number;
  catatan?: string;
}) {
  return request('/perlengkapan/masuk', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deletePerlengkapanMasuk(id: number) {
  return request(`/perlengkapan/masuk/${id}`, { method: 'DELETE' });
}

export function createPerlengkapanPenyesuaian(payload: {
  tanggal: string;
  kode_perlengkapan: string;
  selisih: number;
  alasan: string;
}) {
  return request('/perlengkapan/penyesuaian', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deletePerlengkapanPenyesuaian(id: number) {
  return request(`/perlengkapan/penyesuaian/${id}`, { method: 'DELETE' });
}

export function createMasterPerlengkapan(payload: {
  kode_perlengkapan: string;
  nama_perlengkapan: string;
  kategori: string;
  satuan: string;
  stok_minimum: number;
}) {
  return request('/perlengkapan/master', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateMasterPerlengkapan(
  kode: string,
  payload: {
    nama_perlengkapan?: string;
    kategori?: string;
    satuan?: string;
    stok_minimum?: number;
  },
) {
  return request(`/perlengkapan/master/${encodeURIComponent(kode)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteMasterPerlengkapan(kode: string) {
  return request(`/perlengkapan/master/${encodeURIComponent(kode)}`, {
    method: 'DELETE',
  });
}

export function formatNumberId(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatDateId(isoDate: string): string {
  if (!isoDate || isoDate === '-') return '-';
  const trimmed = isoDate.trim();
  const datePart = trimmed.includes('T') ? trimmed.slice(0, 10) : trimmed;
  const d = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

// --- Produk keluar, laporan, ketertelusuran (Nabil) ---
export const TUJUAN_KELUAR = ['penjualan', 'sampel', 'hibah', 'rusak'] as const;

export interface BatchHasilKemasanRow {
  id: number;
  kode_produk: string;
  nama_produk: string;
  kode_kemasan: string | null;
  jumlah_kemasan: number;
  jumlah_keluar: number;
  sisa: number;
}

export interface BatchSisaRow {
  kode_batch: string;
  nama_produk: string;
  jumlah_diproduksi: number;
  jumlah_keluar: number;
  sisa: number;
  tanggal_expired: string;
  sisa_hari: number;
  status: BatchStatus;
  hasil_kemasan?: BatchHasilKemasanRow[];
}
export interface ProdukKeluarRow {
  id: number;
  tanggal: string;
  kode_batch: string;
  jumlah: number;
  tujuan: string;
  keterangan?: string | null;
  id_hasil_kemasan?: number | null;
  nama_varian?: string | null;
}
export interface ReportData {
  jenis: string;
  judul: string;
  kolom: { key: string; label: string }[];
  baris: Record<string, string | number>[];
}
export interface JejakData {
  batch: Record<string, string | number>;
  hasil_kemasan?: Array<{
    id: number;
    kode_produk: string;
    nama_produk: string;
    kode_kemasan: string | null;
    jumlah_kemasan: number;
    jumlah_keluar: number;
    sisa_kemasan: number;
  }>;
  material: { jenis: string; kode_material: string; nama: string; jumlah_terpakai: number; jumlah_rusak: number; lot: { no_lot: string | null; tgl_sangrai: string | null; tgl_kedaluwarsa: string | null } | null }[];
  keluar: { tanggal: string; tujuan: string; jumlah: number; keterangan: string | null; varian?: string | null }[];
}

export const fetchBatchSisa = () =>
  apiFetch<BatchSisaRow[]>('/outflows/batches');
export const fetchProdukKeluar = () => apiFetch<ProdukKeluarRow[]>('/outflows');
export const fetchJejak = (kode: string) =>
  apiFetch<JejakData>(`/reports/jejak/${encodeURIComponent(kode)}`);
export const reportQuery = (params: Record<string, string>) =>
  new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
export const fetchReport = (
  jenis: string,
  params: Record<string, string>,
  signal?: AbortSignal,
) => {
  const query = reportQuery(params);
  return apiFetch<ReportData>(`/reports/${jenis}${query ? `?${query}` : ''}`, {
    signal,
  });
};
export const reportDownloadUrl = (
  jenis: string,
  params: Record<string, string>,
  format: 'xlsx' | 'pdf',
) => `${getApiBaseUrl()}/reports/${jenis}?${reportQuery({ ...params, format })}`;

export function createProdukKeluar(dto: {
  tanggal: string;
  kode_batch: string;
  jumlah: number;
  tujuan: string;
  keterangan?: string;
  id_hasil_kemasan?: number | null;
}): Promise<ProdukKeluarRow> {
  return apiFetch<ProdukKeluarRow>('/outflows', {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}
