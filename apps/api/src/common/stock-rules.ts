export type StockStatus = 'Aman' | 'Stok menipis' | 'Habis';
export type BatchStatus = 'Habis' | 'Expired' | 'Mendekati expired' | 'Aman';

export interface StockBalanceInput {
  totalMasuk: number;
  totalTerpakai: number;
  totalRusak: number;
  totalPenyesuaian?: number;
}

export interface BatchSortable {
  kode_batch: string;
  tanggal_expired: Date | string;
}

/**
 * R-01: Sisa = total masuk - terpakai - rusak + penyesuaian
 * Rounded to 2 decimals to prevent floating-point drift on decimal kg/meter quantities.
 */
export function calculateStockBalance(input: StockBalanceInput): number {
  const adjustment = input.totalPenyesuaian ?? 0;
  const raw =
    input.totalMasuk - input.totalTerpakai - input.totalRusak + adjustment;
  return Math.round(raw * 100) / 100;
}

/**
 * Stok kosong berstatus "Habis"; stok sampai 10 unit di atas minimum menipis.
 */
export function getStockStatus(sisa: number, stokMinimum: number): StockStatus {
  if (sisa <= 0) return 'Habis';
  return sisa <= stokMinimum + 10 ? 'Stok menipis' : 'Aman';
}

/**
 * R-02: Validate that an outgoing usage or negative adjustment never produces negative stock.
 */
export function validateNonNegativeStock(
  currentBalance: number,
  delta: number,
): { valid: boolean; nextBalance: number; message?: string } {
  const nextBalance = Math.round((currentBalance + delta) * 100) / 100;
  if (nextBalance < 0) {
    return {
      valid: false,
      nextBalance,
      message: `Stok tidak mencukupi. Sisa saat ini ${currentBalance}, perubahan ${delta} akan membuat stok negatif.`,
    };
  }
  return { valid: true, nextBalance };
}

/**
 * Normalize date to UTC midnight so day-difference calculations are timezone-safe.
 */
export function toUtcDateOnly(date: Date | string): Date {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

/**
 * R-03: Expired = tanggal produksi + masa simpan produk (hari).
 */
export function calculateExpiryDate(
  productionDate: Date | string,
  shelfLifeDays: number,
): Date {
  const base = toUtcDateOnly(productionDate);
  base.setUTCDate(base.getUTCDate() + shelfLifeDays);
  return base;
}

/**
 * Calculate remaining days from referenceDate to expiryDate.
 * Negative value means already expired.
 */
export function calculateDaysRemaining(
  expiryDate: Date | string,
  referenceDate: Date | string = new Date(),
): number {
  const exp = toUtcDateOnly(expiryDate).getTime();
  const ref = toUtcDateOnly(referenceDate).getTime();
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((exp - ref) / msPerDay);
}

/**
 * R-04:
 * - Habis bila sisa = 0
 * - Expired bila lewat (sisaHari < 0)
 * - Mendekati expired bila sisaHari <= warningDays
 * - Selain itu Aman
 */
export function calculateBatchStatus(
  sisa: number,
  expiryDate: Date | string,
  warningDays = 10,
  referenceDate: Date | string = new Date(),
): { status: BatchStatus; sisaHari: number } {
  const sisaHari = calculateDaysRemaining(expiryDate, referenceDate);

  if (sisa <= 0) {
    return { status: 'Habis', sisaHari };
  }
  if (sisaHari < 0) {
    return { status: 'Expired', sisaHari };
  }
  if (sisaHari <= warningDays) {
    return { status: 'Mendekati expired', sisaHari };
  }
  return { status: 'Aman', sisaHari };
}

/**
 * R-08: FEFO - batch with earliest expiry date appears first.
 */
export function sortBatchesFefo<T extends BatchSortable>(batches: T[]): T[] {
  return [...batches].sort((a, b) => {
    const timeA = toUtcDateOnly(a.tanggal_expired).getTime();
    const timeB = toUtcDateOnly(b.tanggal_expired).getTime();
    if (timeA !== timeB) return timeA - timeB;
    return a.kode_batch.localeCompare(b.kode_batch);
  });
}
