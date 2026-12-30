import { hariIniWib } from '../common/tanggal';
export const DEFAULT_BATAS_PERINGATAN_HARI = 10;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type StatusBatch = 'Aman' | 'Mendekati expired' | 'Expired' | 'Habis';

export function toUtcDateOnly(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

/**
 * R-03: tanggal_expired = tanggal_produksi + masa_simpan_hari.
 */
export function calculateExpiredDate(
  tanggalProduksi: Date,
  masaSimpanHari: number,
): Date {
  const base = toUtcDateOnly(tanggalProduksi);
  base.setUTCDate(base.getUTCDate() + masaSimpanHari);
  return base;
}

/**
 * Hitung selisih hari dari hari ini (atau tanggal acuan) ke tanggal expired.
 */
export function calculateRemainingDays(
  tanggalExpired: Date,
  referenceDate: Date = new Date(hariIniWib()),
): number {
  const expired = toUtcDateOnly(tanggalExpired).getTime();
  const ref = toUtcDateOnly(referenceDate).getTime();
  return Math.round((expired - ref) / MS_PER_DAY);
}

/**
 * R-04: Habis bila sisa <= 0; Expired bila lewat tanggal expired;
 * Mendekati expired bila sisa hari <= batas peringatan; selain itu Aman.
 */
export function calculateBatchStatus(
  sisaStok: number,
  tanggalExpired: Date,
  batasPeringatanHari: number = DEFAULT_BATAS_PERINGATAN_HARI,
  referenceDate: Date = new Date(hariIniWib()),
): StatusBatch {
  if (sisaStok <= 0) {
    return 'Habis';
  }
  const sisaHari = calculateRemainingDays(tanggalExpired, referenceDate);
  if (sisaHari <= 0) {
    return 'Expired';
  }
  if (sisaHari <= batasPeringatanHari) {
    return 'Mendekati expired';
  }
  return 'Aman';
}

/**
 * R-06: Format kode batch CKJ-YYMMDD-NN.
 */
export function formatKodeBatch(tanggalProduksi: Date, urutan: number): string {
  const d = toUtcDateOnly(tanggalProduksi);
  const yy = String(d.getUTCFullYear()).slice(-2);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const nn = String(urutan).padStart(2, '0');
  return `CKJ-${yy}${mm}${dd}-${nn}`;
}

export function getKodeBatchPrefix(tanggalProduksi: Date): string {
  const d = toUtcDateOnly(tanggalProduksi);
  const yy = String(d.getUTCFullYear()).slice(-2);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `CKJ-${yy}${mm}${dd}-`;
}
