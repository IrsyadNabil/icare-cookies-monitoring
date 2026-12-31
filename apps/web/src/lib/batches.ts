import { apiFetch } from './api-client';

export type StatusBatch = 'Aman' | 'Mendekati expired' | 'Expired' | 'Habis';
export type JenisMaterial = 'bahan' | 'kemasan' | 'label' | 'perlengkapan';

export interface TemplateMaterialItem {
  id?: number;
  jenis: JenisMaterial;
  kode_material: string;
  jumlah_per_pcs: number;
}

export interface MasterProduk {
  kode_produk: string;
  nama_produk: string;
  masa_simpan_hari: number;
  template_material?: TemplateMaterialItem[];
  _count?: {
    batch: number;
  };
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

export interface HasilKemasanBatch {
  id: number;
  kode_batch: string;
  kode_produk: string;
  kode_kemasan: string | null;
  jumlah_kemasan: number;
  jumlah_keluar: number;
  sisa_kemasan: number;
  nama_produk: string;
  produk?: { nama_produk: string };
}

export interface ProdukKeluar {
  id: number;
  tanggal: string;
  kode_batch: string;
  jumlah: number;
  tujuan: string;
  keterangan: string | null;
  dicatat_oleh: number;
  id_hasil_kemasan?: number | null;
  hasilKemasan?: {
    id: number;
    kode_produk: string;
    produk?: { nama_produk: string };
  } | null;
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
  hasil_kemasan?: HasilKemasanBatch[];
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
  satuan_hasil?: 'pcs' | 'kemasan';
  suffix_kemasan?: string;
  hasil_kemasan?: Array<{
    kode_produk: string;
    kode_kemasan?: string | null;
    jumlah_kemasan: number;
  }>;
  material?: CreateBatchMaterialPayload[];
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

export interface CreateProductPayload {
  kode_produk: string;
  nama_produk: string;
  masa_simpan_hari: number;
  template_material?: TemplateMaterialItem[];
}

export interface UpdateProductPayload {
  nama_produk?: string;
  masa_simpan_hari?: number;
  template_material?: TemplateMaterialItem[];
}

export function fetchProducts(): Promise<MasterProduk[]> {
  return apiFetch<MasterProduk[]>('/products');
}

export function createProduct(
  payload: CreateProductPayload,
): Promise<MasterProduk> {
  return apiFetch<MasterProduk>('/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateProduct(
  kodeProduk: string,
  payload: UpdateProductPayload,
): Promise<MasterProduk> {
  return apiFetch<MasterProduk>(
    `/products/${encodeURIComponent(kodeProduk)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteProduct(kodeProduk: string): Promise<void> {
  await apiFetch<void>(`/products/${encodeURIComponent(kodeProduk)}`, {
    method: 'DELETE',
    allowEmpty: true,
  });
}

export function fetchBatches(params?: {
  status?: string;
  kode_produk?: string;
}): Promise<BatchProduksi[]> {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);
  if (params?.kode_produk) query.set('kode_produk', params.kode_produk);
  const qs = query.toString();
  return apiFetch<BatchProduksi[]>(`/batches${qs ? `?${qs}` : ''}`);
}

export function fetchBatchDetail(kodeBatch: string): Promise<BatchProduksi> {
  return apiFetch<BatchProduksi>(
    `/batches/${encodeURIComponent(kodeBatch)}`,
  );
}

export function fetchKodeBatchBerikutnya(
  tanggal: string,
): Promise<{ kode_batch: string }> {
  return apiFetch<{ kode_batch: string }>(
    `/batches/kode-berikutnya?tanggal=${encodeURIComponent(tanggal)}`,
  );
}

export function createBatch(
  payload: CreateBatchPayload,
): Promise<BatchProduksi> {
  return apiFetch<BatchProduksi>('/batches', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createBatches(
  batches: CreateBatchPayload[],
  options?: { satuBatchInduk?: boolean },
): Promise<BatchProduksi[]> {
  return apiFetch<BatchProduksi[]>('/batches/banyak', {
    method: 'POST',
    body: JSON.stringify({
      batches,
      satu_batch_induk: options?.satuBatchInduk ?? false,
    }),
  });
}

export async function deleteBatch(kodeBatch: string): Promise<void> {
  await apiFetch<void>(`/batches/${encodeURIComponent(kodeBatch)}`, {
    method: 'DELETE',
    allowEmpty: true,
  });
}

export function updateBatchHasil(
  kodeBatch: string,
  payload: {
    jumlah_diproduksi?: number;
    jumlah_reject?: number;
    catatan?: string | null;
  },
): Promise<BatchProduksi> {
  return apiFetch<BatchProduksi>(
    `/batches/${encodeURIComponent(kodeBatch)}/hasil`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function addBatchMaterial(
  kodeBatch: string,
  payload: CreateBatchMaterialPayload,
): Promise<BatchProduksi> {
  return apiFetch<BatchProduksi>(
    `/batches/${encodeURIComponent(kodeBatch)}/material`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}
