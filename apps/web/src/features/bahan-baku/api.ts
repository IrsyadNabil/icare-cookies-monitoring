import { ApiError, apiFetch } from '@/lib/api-client';
import type {
  BahanMasuk,
  BahanNotification,
  BahanSummaryRow,
  FefoLotAllocation,
  MasterBahan,
  PemakaianBahanBatch,
  PenyesuaianStok,
  Peran,
} from './types';

export { ApiError as ApiHttpError };

export interface ApiBahanMonitoringResponse {
  mode: 'demo' | 'database';
  referenceDate: string;
  warningDays: number;
  items: Array<Omit<BahanSummaryRow, 'fefo_lots'>>;
  notifications: BahanNotification[];
}

export interface ApiBahanDetailResponse {
  mode: 'demo' | 'database';
  referenceDate: string;
  warningDays: number;
  summary: Omit<BahanSummaryRow, 'fefo_lots'>;
  fefo_lots: FefoLotAllocation[];
  riwayat_masuk: BahanMasuk[];
  riwayat_pemakaian: PemakaianBahanBatch[];
  riwayat_penyesuaian: PenyesuaianStok[];
}

export interface ApiLogRow {
  id: number;
  waktu: string;
  pengguna: number;
  nama_pengguna?: string;
  peran_pengguna?: Peran;
  aksi: string;
  data_lama: Record<string, unknown> | null;
  data_baru: Record<string, unknown> | null;
}

export function fetchBahanBakuMonitoring(): Promise<ApiBahanMonitoringResponse> {
  return apiFetch<ApiBahanMonitoringResponse>('/bahan-baku?warningDays=30');
}

export function fetchBahanBakuDetail(
  kodeBahan: string,
): Promise<ApiBahanDetailResponse> {
  return apiFetch<ApiBahanDetailResponse>(
    `/bahan-baku/${encodeURIComponent(kodeBahan)}/detail?warningDays=30`,
  );
}

export function fetchBahanBakuLogs(): Promise<ApiLogRow[]> {
  return apiFetch<ApiLogRow[]>('/bahan-baku/log-aktivitas');
}

export function createBahanMasukApi(payload: {
  tanggal: string;
  kode_bahan: string;
  jumlah: number;
  sumber: string;
  no_lot?: string;
  tgl_kedaluwarsa?: string;
  tgl_sangrai?: string;
  catatan?: string;
}) {
  return apiFetch('/bahan-baku/masuk', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createPenyesuaianBahanApi(payload: {
  tanggal: string;
  kode_bahan: string;
  selisih: number;
  alasan: string;
}) {
  return apiFetch('/bahan-baku/penyesuaian', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createMasterBahanApi(payload: MasterBahan) {
  return apiFetch<MasterBahan>('/bahan-baku/master', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateMasterBahanApi(
  kodeBahan: string,
  payload: Partial<Omit<MasterBahan, 'kode_bahan'>>,
) {
  return apiFetch<MasterBahan>(
    `/bahan-baku/master/${encodeURIComponent(kodeBahan)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function deleteMasterBahanApi(kodeBahan: string) {
  return apiFetch(`/bahan-baku/master/${encodeURIComponent(kodeBahan)}`, {
    method: 'DELETE',
    allowEmpty: true,
  });
}

export function deleteBahanMasukApi(id: number) {
  return apiFetch(`/bahan-baku/masuk/${id}`, {
    method: 'DELETE',
    allowEmpty: true,
  });
}

export function deletePenyesuaianBahanApi(id: number) {
  return apiFetch(`/bahan-baku/penyesuaian/${id}`, {
    method: 'DELETE',
    allowEmpty: true,
  });
}
