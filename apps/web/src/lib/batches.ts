export type StatusBatch = 'Aman' | 'Mendekati expired' | 'Expired' | 'Habis';
export type JenisMaterial = 'bahan' | 'kemasan' | 'label' | 'perlengkapan';

export interface MasterProduk {
  kode_produk: string;
  nama_produk: string;
  masa_simpan_hari: number;
}

export interface PemakaianMaterialBatch {
  id: number;
  kode_batch: string;
  jenis: JenisMaterial;
  kode_material: string;
  id_bahan_masuk: number | null;
  jumlah_terpakai: string | number;
  jumlah_rusak: string | number;
}

export interface ProdukKeluar {
  id: number;
  tanggal: string;
  kode_batch: string;
  jumlah: number;
  tujuan: string;
  keterangan: string | null;
  dicatat_oleh: number;
}

export interface BatchProduksi {
  kode_batch: string;
  tanggal_produksi: string;
  kode_produk: string;
  jumlah_diproduksi: number;
  jumlah_reject: number;
  tanggal_expired: string;
  status: StatusBatch;
  pelaksana: string;
  catatan: string | null;
  produk: MasterProduk;
  total_keluar: number;
  sisa_stok: number;
  sisa_hari: number;
  material?: PemakaianMaterialBatch[];
  keluar?: ProdukKeluar[];
}

export interface CreateBatchMaterialPayload {
  jenis: JenisMaterial;
  kode_material: string;
  id_bahan_masuk?: number | null;
  jumlah_terpakai: number;
  jumlah_rusak?: number;
}

export interface CreateBatchPayload {
  tanggal_produksi: string;
  kode_produk: string;
  jumlah_diproduksi: number;
  jumlah_reject: number;
  pelaksana: string;
  catatan?: string | null;
  material?: CreateBatchMaterialPayload[];
}

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

// Pilihan produk awal (sementara API /products dikerjakan Albert)
export const PRODUK_OPTIONS: MasterProduk[] = [
  {
    kode_produk: 'CKJ-250',
    nama_produk: 'Cookies jagung 250 g',
    masa_simpan_hari: 30,
  },
  {
    kode_produk: 'CKJ-500',
    nama_produk: 'Cookies jagung 500 g',
    masa_simpan_hari: 30,
  },
];

const PRODUK_STORAGE_KEY = 'cookies-monitoring:master-produk';

export function loadLocalProduk(): MasterProduk[] {
  if (typeof window === 'undefined') return PRODUK_OPTIONS;
  try {
    const raw = window.localStorage.getItem(PRODUK_STORAGE_KEY);
    if (!raw) return PRODUK_OPTIONS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // abaikan error baca localStorage
  }
  return PRODUK_OPTIONS;
}

export function saveLocalProduk(items: MasterProduk[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PRODUK_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // abaikan error simpan localStorage
  }
}

export const JENIS_MATERIAL_OPTIONS: { value: JenisMaterial; label: string }[] =
  [
    { value: 'bahan', label: 'Bahan baku' },
    { value: 'kemasan', label: 'Kemasan' },
    { value: 'label', label: 'Label' },
    { value: 'perlengkapan', label: 'Perlengkapan' },
  ];

export function formatTanggalID(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function addDaysIso(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return '';
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.message === 'string') return data.message;
    if (Array.isArray(data?.message)) return data.message.join(', ');
  } catch {
    // abaikan error parse JSON
  }
  return `Permintaan gagal (status ${res.status})`;
}

export async function fetchBatches(params?: {
  status?: string;
  kode_produk?: string;
}): Promise<BatchProduksi[]> {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);
  if (params?.kode_produk) query.set('kode_produk', params.kode_produk);
  const qs = query.toString();
  const res = await fetch(`${API_URL}/batches${qs ? `?${qs}` : ''}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function fetchBatchDetail(
  kodeBatch: string,
): Promise<BatchProduksi> {
  const res = await fetch(
    `${API_URL}/batches/${encodeURIComponent(kodeBatch)}`,
    { credentials: 'include', cache: 'no-store' },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function createBatch(
  payload: CreateBatchPayload,
): Promise<BatchProduksi> {
  const res = await fetch(`${API_URL}/batches`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function deleteBatch(kodeBatch: string): Promise<void> {
  const res = await fetch(
    `${API_URL}/batches/${encodeURIComponent(kodeBatch)}`,
    { method: 'DELETE', credentials: 'include' },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
}

export async function updateBatchHasil(
  kodeBatch: string,
  payload: {
    jumlah_diproduksi?: number;
    jumlah_reject?: number;
    catatan?: string | null;
  },
): Promise<BatchProduksi> {
  const res = await fetch(
    `${API_URL}/batches/${encodeURIComponent(kodeBatch)}/hasil`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function addBatchMaterial(
  kodeBatch: string,
  payload: CreateBatchMaterialPayload,
): Promise<BatchProduksi> {
  const res = await fetch(
    `${API_URL}/batches/${encodeURIComponent(kodeBatch)}/material`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}
