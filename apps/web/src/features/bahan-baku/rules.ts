import type {
  BahanMasuk,
  BahanNotification,
  BahanSummaryRow,
  ExpiryStatus,
  FefoLotAllocation,
  MasterBahan,
  PemakaianBahanBatch,
  PenyesuaianStok,
  Peran,
  StockStatus,
} from './types';

export const REFERENCE_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
}).format(new Date());
export const DEFAULT_EXPIRY_WARNING_DAYS = 30;

/**
 * R-01: Sisa = total masuk - total terpakai - rusak +/- penyesuaian.
 * Dibulatkan 2 desimal untuk menghindari selisih floating-point pada satuan kg.
 */
export function calculateStockBalance(params: {
  totalMasuk: number;
  totalTerpakai: number;
  totalRusak: number;
  totalPenyesuaian: number;
}): number {
  const raw =
    params.totalMasuk -
    params.totalTerpakai -
    params.totalRusak +
    params.totalPenyesuaian;
  return Math.round(raw * 100) / 100;
}

/**
 * R-05: Sisa <= 0 -> Habis; Sisa < stok_minimum -> Stok menipis; selain itu Aman.
 */
export function getBahanStockStatus(
  sisa: number,
  stokMinimum: number,
): StockStatus {
  if (sisa <= 0) return 'Habis';
  if (sisa < stokMinimum) return 'Stok menipis';
  return 'Aman';
}

/**
 * R-02: Penolakan bila perubahan membuat stok negatif.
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
      message: `Stok tidak boleh negatif. Sisa saat ini ${formatNumberId(currentBalance)}, selisih ${formatNumberId(delta)} akan menghasilkan ${formatNumberId(nextBalance)}.`,
    };
  }
  return { valid: true, nextBalance };
}

export function calculateDaysRemaining(
  targetIsoDate: string,
  referenceIsoDate = REFERENCE_DATE,
): number {
  const target = new Date(`${targetIsoDate}T00:00:00`);
  const ref = new Date(`${referenceIsoDate}T00:00:00`);
  const diffMs = target.getTime() - ref.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function getExpiryStatus(
  expiryIsoDate: string | null | undefined,
  warningDays = DEFAULT_EXPIRY_WARNING_DAYS,
  referenceIsoDate = REFERENCE_DATE,
): { status: ExpiryStatus; daysRemaining: number | null } {
  if (!expiryIsoDate) {
    return { status: 'tidak_ada', daysRemaining: null };
  }
  const daysRemaining = calculateDaysRemaining(expiryIsoDate, referenceIsoDate);
  if (daysRemaining <= 0) {
    return { status: 'kedaluwarsa', daysRemaining };
  }
  if (daysRemaining <= warningDays) {
    return { status: 'mendekati', daysRemaining };
  }
  return { status: 'aman', daysRemaining };
}

/**
 * R-11: Hitung alokasi FEFO (kedaluwarsa terdekat dipakai lebih dulu)
 * agar lot yang masih tersisa terlihat urut di Detail Bahan Baku.
 */
export function buildFefoLots(
  masukList: BahanMasuk[],
  totalConsumed: number,
  warningDays = DEFAULT_EXPIRY_WARNING_DAYS,
  referenceIsoDate = REFERENCE_DATE,
): FefoLotAllocation[] {
  const sorted = [...masukList].sort((a, b) => {
    const expA = a.tgl_kedaluwarsa ?? '9999-12-31';
    const expB = b.tgl_kedaluwarsa ?? '9999-12-31';
    if (expA !== expB) return expA.localeCompare(expB);
    if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
    return a.id - b.id;
  });

  let remainingConsumption = Math.max(0, totalConsumed);
  return sorted.map((lot) => {
    const usedFromLot = Math.min(lot.jumlah, remainingConsumption);
    remainingConsumption = Math.round((remainingConsumption - usedFromLot) * 100) / 100;
    const perkiraanSisa = Math.round((lot.jumlah - usedFromLot) * 100) / 100;
    const { status, daysRemaining } = getExpiryStatus(
      lot.tgl_kedaluwarsa,
      warningDays,
      referenceIsoDate,
    );

    return {
      id_masuk: lot.id,
      tanggal_masuk: lot.tanggal,
      sumber: lot.sumber,
      no_lot: lot.no_lot ?? null,
      tgl_sangrai: lot.tgl_sangrai ?? null,
      tgl_kedaluwarsa: lot.tgl_kedaluwarsa ?? null,
      jumlah_awal: lot.jumlah,
      perkiraan_sisa: perkiraanSisa,
      sisa_hari: daysRemaining,
      expiry_status: status,
    };
  });
}

export function buildBahanSummaryRows(params: {
  masterBahan: MasterBahan[];
  bahanMasuk: BahanMasuk[];
  pemakaian: PemakaianBahanBatch[];
  penyesuaian: PenyesuaianStok[];
  warningDays?: number;
  referenceDate?: string;
}): BahanSummaryRow[] {
  const warningDays = params.warningDays ?? DEFAULT_EXPIRY_WARNING_DAYS;
  const referenceDate = params.referenceDate ?? REFERENCE_DATE;

  return params.masterBahan.map((m) => {
    const masukList = params.bahanMasuk.filter(
      (r) => r.kode_bahan === m.kode_bahan,
    );
    const pemakaianList = params.pemakaian.filter(
      (p) => p.kode_material === m.kode_bahan,
    );
    const penyesuaianList = params.penyesuaian.filter(
      (s) => s.kode_item === m.kode_bahan,
    );

    const totalMasuk = round2(masukList.reduce((acc, r) => acc + r.jumlah, 0));
    const totalTerpakai = round2(
      pemakaianList.reduce((acc, p) => acc + p.jumlah_terpakai, 0),
    );
    const totalRusak = round2(
      pemakaianList.reduce((acc, p) => acc + p.jumlah_rusak, 0),
    );
    const totalPenyesuaian = round2(
      penyesuaianList.reduce((acc, s) => acc + s.selisih, 0),
    );

    const sisa = calculateStockBalance({
      totalMasuk,
      totalTerpakai,
      totalRusak,
      totalPenyesuaian,
    });
    const status = getBahanStockStatus(sisa, m.stok_minimum);

    const totalConsumedNet = Math.max(
      0,
      totalTerpakai + totalRusak - totalPenyesuaian,
    );
    const fefoLots = buildFefoLots(
      masukList,
      totalConsumedNet,
      warningDays,
      referenceDate,
    );

    const activeLotWithExpiry = fefoLots.find(
      (lot) => lot.perkiraan_sisa > 0 && lot.tgl_kedaluwarsa,
    );
    const fallbackLotWithExpiry = fefoLots.find((lot) => lot.tgl_kedaluwarsa);
    const nearestLot = activeLotWithExpiry ?? fallbackLotWithExpiry ?? null;
    const nearestExpiry = nearestLot?.tgl_kedaluwarsa ?? null;
    const expiryInfo = getExpiryStatus(
      nearestExpiry,
      warningDays,
      referenceDate,
    );

    const sortedMasukDesc = [...masukList].sort((a, b) => {
      if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal);
      return b.id - a.id;
    });
    const sortedPenyesuaianDesc = [...penyesuaianList].sort((a, b) => {
      if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal);
      return b.id - a.id;
    });

    return {
      kode_bahan: m.kode_bahan,
      nama_bahan: m.nama_bahan,
      satuan: m.satuan,
      stok_minimum: m.stok_minimum,
      total_masuk: totalMasuk,
      total_terpakai: totalTerpakai,
      total_rusak: totalRusak,
      total_penyesuaian: totalPenyesuaian,
      sisa,
      status,
      nearest_expiry: nearestExpiry,
      nearest_expiry_days: expiryInfo.daysRemaining,
      expiry_status: expiryInfo.status,
      last_masuk: sortedMasukDesc[0] ?? null,
      last_penyesuaian: sortedPenyesuaianDesc[0] ?? null,
      fefo_lots: fefoLots,
    };
  });
}

export function buildBahanNotifications(
  rows: BahanSummaryRow[],
): BahanNotification[] {
  const list: BahanNotification[] = [];

  for (const row of rows) {
    if (row.status === 'Habis') {
      list.push({
        id: `habis-${row.kode_bahan}`,
        kode_bahan: row.kode_bahan,
        nama_bahan: row.nama_bahan,
        level: 'kritis',
        kategori: 'habis',
        judul: `Stok ${row.nama_bahan} habis`,
        pesan: `Sisa 0 ${row.satuan} (minimum ${formatNumberId(row.stok_minimum)} ${row.satuan}). Segera catat pembelian atau penepungan.`,
      });
    } else if (row.status === 'Stok menipis') {
      list.push({
        id: `menipis-${row.kode_bahan}`,
        kode_bahan: row.kode_bahan,
        nama_bahan: row.nama_bahan,
        level: 'peringatan',
        kategori: 'stok_menipis',
        judul: `Stok ${row.nama_bahan} menipis`,
        pesan: `Sisa ${formatNumberId(row.sisa)} ${row.satuan} di bawah batas minimum (${formatNumberId(row.stok_minimum)} ${row.satuan}).`,
      });
    }

    if (
      row.nearest_expiry &&
      row.sisa > 0 &&
      (row.expiry_status === 'kedaluwarsa' || row.expiry_status === 'mendekati')
    ) {
      const days = row.nearest_expiry_days ?? 0;
      list.push({
        id: `exp-${row.kode_bahan}`,
        kode_bahan: row.kode_bahan,
        nama_bahan: row.nama_bahan,
        level: row.expiry_status === 'kedaluwarsa' ? 'kritis' : 'peringatan',
        kategori: 'bahan_kedaluwarsa',
        judul:
          row.expiry_status === 'kedaluwarsa'
            ? `${row.nama_bahan} melewati kedaluwarsa`
            : `${row.nama_bahan} mendekati kedaluwarsa`,
        pesan:
          days <= 0
            ? `Tanggal kedaluwarsa ${formatDateId(row.nearest_expiry)} telah lewat. Pisahkan lot terkait.`
            : `Kedaluwarsa dalam ${days} hari (${formatDateId(row.nearest_expiry)}). Pakai lot ini lebih dulu (FEFO).`,
      });
    }
  }

  return list.sort((a, b) => {
    if (a.level === b.level) return 0;
    return a.level === 'kritis' ? -1 : 1;
  });
}

export function canInputStokMasuk(peran: Peran): boolean {
  return peran === 'ADMIN' || peran === 'OPERATOR' || peran === 'PENGURUS';
}

export function canAdjustStock(peran: Peran): boolean {
  return peran === 'ADMIN' || peran === 'PENGURUS';
}

export function canManageMasterBahan(peran: Peran): boolean {
  return peran === 'ADMIN';
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Parsing angka desimal input pengguna Indonesia (mendukung koma `,` dan titik `.`, serta tanda `+`/`-`).
 */
export function parseLocaleNumber(raw: string): number {
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!normalized || normalized === '+' || normalized === '-') {
    return Number.NaN;
  }
  return Number(normalized);
}

export function formatNumberId(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatSignedNumberId(value: number, unit?: string): string {
  const formatted = formatNumberId(Math.abs(value));
  const prefix = value > 0 ? '+' : value < 0 ? '−' : '';
  return unit ? `${prefix}${formatted} ${unit}` : `${prefix}${formatted}`;
}

export function formatDateId(isoDate?: string | null): string {
  if (!isoDate || isoDate === '-') return '—';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatDateSlash(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTimeId(isoDateTime: string): string {
  const d = new Date(isoDateTime);
  if (Number.isNaN(d.getTime())) return isoDateTime;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}
