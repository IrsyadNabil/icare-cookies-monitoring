const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export type UserRole = 'ADMIN' | 'PENGURUS' | 'OPERATOR' | 'PEMBINA';
export type ItemType = 'kemasan' | 'label';

export interface StockItem {
  kode: string;
  nama: string;
  jenis: ItemType;
  ukuran?: string;
  satuan: string;
  masuk: number;
  terpakai: number;
  rusak: number;
  penyesuaian: number;
  sisa?: number;
  stok_minimum?: number;
  stokMinimum: number;
}

export interface BatchReconciliation {
  kodeBatch: string;
  tanggal: string;
  produk: string;
  kemasanKode: string;
  kemasanTerisi: number;
  labelTerpakai: number;
}

async function request<T>(path: string, role: UserRole, options?: RequestInit): Promise<T> {
  void role;
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Gagal menghubungi API (${res.status})`);
  }
  return data as T;
}

export async function fetchStock(role: UserRole): Promise<StockItem[]> {
  const rows = await request<any[]>('/kemasan-label/stock', role);
  return rows.map((r) => ({
    kode: r.kode,
    nama: r.nama,
    jenis: r.jenis,
    ukuran: r.ukuran,
    satuan: r.satuan || 'pcs',
    masuk: Number(r.masuk),
    terpakai: Number(r.terpakai),
    rusak: Number(r.rusak),
    penyesuaian: Number(r.penyesuaian || 0),
    stokMinimum: Number(r.stok_minimum ?? r.stokMinimum ?? 0),
  }));
}

export async function fetchReconciliation(role: UserRole): Promise<BatchReconciliation[]> {
  const rows = await request<any[]>('/kemasan-label/reconciliation', role);
  return rows.map((r) => ({
    kodeBatch: r.kode_batch,
    tanggal: String(r.tanggal_produksi).slice(0, 10),
    produk: r.produk,
    kemasanKode: 'KMS-01',
    kemasanTerisi: Number(r.kemasan_terisi),
    labelTerpakai: Number(r.label_terpakai),
  }));
}

export function postReceipt(
  role: UserRole,
  body: { jenis: ItemType; kode: string; tanggal: string; jumlah: number; catatan?: string },
) {
  return request('/kemasan-label/receipts', role, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function postAdjustment(
  role: UserRole,
  body: { jenis: ItemType; kode: string; selisih: number; alasan: string },
) {
  return request('/kemasan-label/adjustments', role, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function postMasterItem(
  role: UserRole,
  body: { jenis: ItemType; kode: string; nama: string; ukuran?: string; stok_minimum: number },
) {
  if (body.jenis === 'kemasan') {
    return request('/kemasan-label/master/kemasan', role, {
      method: 'POST',
      body: JSON.stringify({
        kode_kemasan: body.kode,
        nama_ukuran: body.nama,
        satuan: 'pcs',
        stok_minimum: body.stok_minimum,
      }),
    });
  }
  return request('/kemasan-label/master/label', role, {
    method: 'POST',
    body: JSON.stringify({
      kode_label: body.kode,
      nama_varian: body.nama,
      ukuran: body.ukuran || '-',
      stok_minimum: body.stok_minimum,
    }),
  });
}
