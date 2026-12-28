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

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:3001';

export class ApiHttpError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiHttpError';
  }
}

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

async function apiRequest<T>(
  path: string,
  options?: RequestInit & { user?: PenggunaDemo },
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options?.user) {
    headers['x-user-role'] = options.user.peran;
    headers['x-user-id'] = String(options.user.id);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...headers,
      ...(options?.headers as Record<string, string> | undefined),
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    let message = `Permintaan gagal (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.message === 'string') {
        message = body.message;
      } else if (Array.isArray(body?.message)) {
        message = body.message.join(', ');
      }
    } catch {
      // ignore non-JSON body
    }
    throw new ApiHttpError(message, res.status);
  }

  return res.json() as Promise<T>;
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
