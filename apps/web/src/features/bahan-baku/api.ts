import { ApiError, apiFetch } from '@/lib/api-client';
import type {
  BahanMasuk,
  BahanNotification,
  BahanSummaryRow,
  FefoLotAllocation,
  MasterBahan,
  PemakaianBahanBatch,
  PenggunaDemo,
  PenyesuaianStok,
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
  aksi: string;
  data_lama: Record<string, unknown> | null;
  data_baru: Record<string, unknown> | null;
}

function apiRequest<T>(
  path: string,
  options?: RequestInit & { user?: PenggunaDemo },
): Promise<T> {
  const { user, headers: customHeaders, ...init } = options ?? {};
  const headers: Record<string, string> = {};

  // @deprecated Header sementara untuk kompatibilitas BahanBakuController
  // sebelum otorisasi backend beralih penuh ke session (@CurrentUser).
  if (user) {
    headers['x-user-role'] = user.peran;
    headers['x-user-id'] = String(user.id);
  }

  return apiFetch<T>(path, {
    ...init,
    headers: {
      ...headers,
      ...(customHeaders as Record<string, string> | undefined),
    },
  });
}

export function fetchBahanBakuMonitoring(): Promise<ApiBahanMonitoringResponse> {
  return apiRequest<ApiBahanMonitoringResponse>('/bahan-baku?warningDays=30');
}

export function fetchBahanBakuDetail(
  kodeBahan: string,
): Promise<ApiBahanDetailResponse> {
  return apiRequest<ApiBahanDetailResponse>(
    `/bahan-baku/${encodeURIComponent(kodeBahan)}/detail?warningDays=30`,
  );
}

export function fetchBahanBakuLogs(): Promise<ApiLogRow[]> {
  return apiRequest<ApiLogRow[]>('/bahan-baku/log-aktivitas');
}

export function createBahanMasukApi(
  payload: {
    tanggal: string;
    kode_bahan: string;
    jumlah: number;
    sumber: string;
    no_lot?: string;
    tgl_kedaluwarsa?: string;
    tgl_sangrai?: string;
    catatan?: string;
  },
  user: PenggunaDemo,
) {
  return apiRequest('/bahan-baku/masuk', {
    method: 'POST',
    user,
    body: JSON.stringify({
      ...payload,
      dicatat_oleh: user.id,
    }),
  });
}

export function createPenyesuaianBahanApi(
  payload: {
    tanggal: string;
    kode_bahan: string;
    selisih: number;
    alasan: string;
  },
  user: PenggunaDemo,
) {
  return apiRequest('/bahan-baku/penyesuaian', {
    method: 'POST',
    user,
    body: JSON.stringify({
      ...payload,
      dicatat_oleh: user.id,
    }),
  });
}

export function createMasterBahanApi(
  payload: MasterBahan,
  user: PenggunaDemo,
) {
  return apiRequest<MasterBahan>('/bahan-baku/master', {
    method: 'POST',
    user,
    body: JSON.stringify(payload),
  });
}

export function updateMasterBahanApi(
  kodeBahan: string,
  payload: Partial<Omit<MasterBahan, 'kode_bahan'>>,
  user: PenggunaDemo,
) {
  return apiRequest<MasterBahan>(
    `/bahan-baku/master/${encodeURIComponent(kodeBahan)}`,
    {
      method: 'PATCH',
      user,
      body: JSON.stringify(payload),
    },
  );
}

export function deleteMasterBahanApi(kodeBahan: string, user: PenggunaDemo) {
  return apiRequest(`/bahan-baku/master/${encodeURIComponent(kodeBahan)}`, {
    method: 'DELETE',
    user,
  });
}

export function deleteBahanMasukApi(id: number, user: PenggunaDemo) {
  return apiRequest(`/bahan-baku/masuk/${id}`, {
    method: 'DELETE',
    user,
  });
}

export function deletePenyesuaianBahanApi(id: number, user: PenggunaDemo) {
  return apiRequest(`/bahan-baku/penyesuaian/${id}`, {
    method: 'DELETE',
    user,
  });
}
