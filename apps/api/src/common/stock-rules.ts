import { hariIniWib } from './tanggal';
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
 * Round stock quantities to 2 decimal places safely to prevent floating-point drift.
 */
export function roundStock(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Math.sign(value) * 1e-9) * 100) / 100;
}

/**
 * R-01: Sisa = total masuk - terpakai - rusak + penyesuaian
 * Rounded to 2 decimals to prevent floating-point drift on decimal kg/meter quantities.
 */
export function calculateStockBalance(input: StockBalanceInput): number {
  const adjustment = input.totalPenyesuaian ?? 0;
  return roundStock(
    input.totalMasuk - input.totalTerpakai - input.totalRusak + adjustment,
  );
}

/**
 * Stok kosong berstatus "Habis"; sisa < stok minimum berstatus "Stok menipis".
 */
export function getStockStatus(sisa: number, stokMinimum: number): StockStatus {
  if (sisa <= 0) return 'Habis';
  return sisa < stokMinimum ? 'Stok menipis' : 'Aman';
}

/**
 * R-02: Validate that an outgoing usage or negative adjustment never produces negative stock.
 */
export function validateNonNegativeStock(
  currentBalance: number,
  delta: number,
): { valid: boolean; nextBalance: number; message?: string } {
  const nextBalance = roundStock(currentBalance + delta);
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
  referenceDate: Date | string = hariIniWib(),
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
  referenceDate: Date | string = hariIniWib(),
): { status: BatchStatus; sisaHari: number } {
  const sisaHari = calculateDaysRemaining(expiryDate, referenceDate);

  if (sisa <= 0) {
    return { status: 'Habis', sisaHari };
  }
  if (sisaHari <= 0) {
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

export const POLA_PEMUSNAHAN = /kedaluwarsa|expired|musnah/i;

export interface LotStok {
  id: number;
  tanggal: string;
  jumlah: number;
  tgl_kedaluwarsa?: string | null;
}

/**
 * Deterministic FEFO comparator:
 * 1) Earliest tgl_kedaluwarsa first (null last)
 * 2) Earliest entry date (tanggal) first
 * 3) Lowest lot id first
 */
export function compareLotsFefo(a: LotStok, b: LotStok): number {
  const expCompare = (a.tgl_kedaluwarsa ?? '9999-12-31').localeCompare(
    b.tgl_kedaluwarsa ?? '9999-12-31',
  );
  if (expCompare !== 0) return expCompare;
  const dateCompare = a.tanggal.localeCompare(b.tanggal);
  if (dateCompare !== 0) return dateCompare;
  return a.id - b.id;
}

/**
 * Saldo langsung satu lot berdasarkan transaksi yang secara eksplisit mereferensikan id lot tersebut.
 */
export function hitungSaldoLangsungLot(
  jumlahMasuk: number,
  totalKeluarLot: number,
): number {
  return roundStock(jumlahMasuk - totalKeluarLot);
}

/**
 * Perkiraan sisa tiap lot. Pengurangan diproses urut tanggal dengan urutan deterministik:
 * transaksi dengan idLot eksplisit diproses terlebih dahulu pada tanggal yang sama,
 * lalu pemakaian tanpa lot dan penyesuaian secara FEFO.
 */
export function hitungSisaLot(
  lots: LotStok[],
  pemakaian: Array<{ tanggal: string; jumlah: number; idLot?: number | null }>,
  penyesuaian: Array<{ tanggal: string; selisih: number; alasan: string }>,
): Map<number, number> {
  const urut = [...lots].sort(compareLotsFefo);
  const sisa = new Map(urut.map((l) => [l.id, roundStock(l.jumlah)]));
  const riwayat: Array<{ id: number; jumlah: number }> = [];
  const kejadian = [
    ...pemakaian.map((p) => ({ ...p, buang: false })),
    ...penyesuaian.map((s) => ({
      tanggal: s.tanggal,
      jumlah: -s.selisih,
      idLot: null as number | null,
      buang: s.selisih < 0 && POLA_PEMUSNAHAN.test(s.alasan),
    })),
  ].sort((a, b) => {
    const dateCompare = a.tanggal.localeCompare(b.tanggal);
    if (dateCompare !== 0) return dateCompare;
    const explicitA = a.idLot != null ? 0 : 1;
    const explicitB = b.idLot != null ? 0 : 1;
    if (explicitA !== explicitB) return explicitA - explicitB;
    const buangA = a.buang ? 1 : 0;
    const buangB = b.buang ? 1 : 0;
    return buangA - buangB;
  });

  for (const k of kejadian) {
    // Selisih positif: kembalikan ke lot yang terakhir dikurangi
    let tambah = roundStock(-k.jumlah);
    while (tambah > 0 && riwayat.length > 0) {
      const akhir = riwayat[riwayat.length - 1];
      const n = Math.min(akhir.jumlah, tambah);
      sisa.set(akhir.id, roundStock(sisa.get(akhir.id)! + n));
      akhir.jumlah = roundStock(akhir.jumlah - n);
      tambah = roundStock(tambah - n);
      if (akhir.jumlah <= 0) riwayat.pop();
    }

    const peringkat = (l: LotStok) => {
      if (l.id === k.idLot) return 0;
      const expired = !!l.tgl_kedaluwarsa && l.tgl_kedaluwarsa <= k.tanggal;
      const sudahMasuk = l.tanggal <= k.tanggal;
      if (sudahMasuk && expired === k.buang) return 1;
      return expired === k.buang ? 2 : 3;
    };
    let butuh = Math.max(0, roundStock(k.jumlah));
    for (const l of [...urut].sort(
      (a, b) => peringkat(a) - peringkat(b) || compareLotsFefo(a, b),
    )) {
      const n = Math.min(sisa.get(l.id)!, butuh);
      if (n <= 0) continue;
      sisa.set(l.id, roundStock(sisa.get(l.id)! - n));
      butuh = roundStock(butuh - n);
      riwayat.push({ id: l.id, jumlah: n });
    }
  }
  return sisa;
}