import { z } from 'zod';

export const JENIS_MATERIAL = [
  'bahan',
  'kemasan',
  'label',
  'perlengkapan',
] as const;

export const STATUS_BATCH = [
  'Aman',
  'Mendekati expired',
  'Expired',
  'Habis',
] as const;

/**
 * Skema item template pemakaian material per 1 pcs kemasan produk.
 */
export const templateMaterialItemSchema = z.object({
  jenis: z.enum(JENIS_MATERIAL),
  kode_material: z.string().trim().min(1, 'Kode material wajib diisi'),
  jumlah_per_pcs: z.coerce
    .number()
    .positive('Jumlah per pcs harus lebih dari 0'),
});

/**
 * Skema validasi pembuatan/penambahan Master Produk (D-04, R-03).
 */
export const createProductSchema = z.object({
  kode_produk: z
    .string()
    .trim()
    .min(1, 'Kode produk wajib diisi')
    .max(30, 'Kode produk maksimal 30 karakter'),
  nama_produk: z
    .string()
    .trim()
    .min(1, 'Nama produk wajib diisi')
    .max(100, 'Nama produk maksimal 100 karakter'),
  masa_simpan_hari: z.coerce
    .number()
    .int('Masa simpan harus bilangan bulat')
    .positive('Masa simpan harus lebih dari 0 hari'),
  template_material: z.array(templateMaterialItemSchema).optional(),
});

/**
 * Skema item pemakaian material per batch (D-02, D-09, R-01, R-07).
 */
export const pemakaianMaterialItemSchema = z.object({
  jenis: z.enum(JENIS_MATERIAL),
  kode_material: z.string().trim().min(1, 'Kode material wajib diisi'),
  id_bahan_masuk: z.coerce
    .number()
    .int('ID bahan masuk harus bilangan bulat')
    .positive('ID bahan masuk tidak valid')
    .optional()
    .nullable(),
  jumlah_terpakai: z.coerce
    .number()
    .positive('Jumlah terpakai harus lebih dari 0'),
  jumlah_rusak: z.coerce
    .number()
    .nonnegative('Jumlah rusak tidak boleh negatif')
    .default(0),
});

export const hasilKemasanItemSchema = z.object({
  kode_produk: z.string().trim().min(1, 'Kode produk varian wajib diisi'),
  kode_kemasan: z.string().trim().min(1).optional().nullable(),
  jumlah_kemasan: z.coerce
    .number()
    .int('Jumlah kemasan harus bilangan bulat')
    .positive('Jumlah kemasan harus lebih dari 0'),
});

/**
 * Skema validasi pembuatan Batch Produksi baru (D-01, D-02, D-03, R-06).
 * tanggal_expired dan status dihitung otomatis oleh sistem (R-03, R-04).
 */
export const createBatchSchema = z.object({
  kode_batch: z
    .string()
    .trim()
    .regex(
      /^CKJ-\d{6}-\d{2}(?:-[A-Z0-9]{1,12})?$/,
      'Format kode batch harus CKJ-YYMMDD-NN (opsional akhiran ukuran, contoh: CKJ-261128-01-250G)',
    )
    .optional(),
  tanggal_produksi: z.coerce.date({
    errorMap: () => ({ message: 'Tanggal produksi tidak valid' }),
  }),
  kode_produk: z.string().trim().min(1, 'Kode produk wajib diisi'),
  jumlah_diproduksi: z.coerce
    .number()
    .int('Jumlah diproduksi harus bilangan bulat')
    .positive('Jumlah diproduksi harus lebih dari 0'),
  jumlah_reject: z.coerce
    .number()
    .int('Jumlah reject harus bilangan bulat')
    .nonnegative('Jumlah reject tidak boleh negatif')
    .default(0),
  pelaksana: z
    .string()
    .trim()
    .min(1, 'Pelaksana wajib diisi')
    .max(100, 'Nama pelaksana maksimal 100 karakter'),
  catatan: z
    .string()
    .trim()
    .max(500, 'Catatan maksimal 500 karakter')
    .optional()
    .nullable(),
  satuan_hasil: z.enum(['pcs', 'kemasan']).optional(),
  suffix_kemasan: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{1,12}$/, 'Akhiran kemasan hanya boleh huruf besar dan angka')
    .optional(),
  hasil_kemasan: z.array(hasilKemasanItemSchema).optional(),
  material: z
    .array(pemakaianMaterialItemSchema, {
      required_error: 'Pemakaian bahan baku wajib diisi',
      invalid_type_error: 'Pemakaian material harus berupa daftar',
    })
    .refine(
      (items) => items.some((item) => item.jenis === 'bahan'),
      'Batch wajib memiliki minimal satu bahan baku',
    ),
});

export type TemplateMaterialItemInput = z.infer<
  typeof templateMaterialItemSchema
>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type PemakaianMaterialItemInput = z.infer<
  typeof pemakaianMaterialItemSchema
>;
export type HasilKemasanItemInput = z.infer<typeof hasilKemasanItemSchema>;
export type CreateBatchInput = z.infer<typeof createBatchSchema>;
