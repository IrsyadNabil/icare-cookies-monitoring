import {
  calculateBatchStatus,
  calculateExpiryDate,
  calculateStockBalance,
  getStockStatus,
  sortBatchesFefo,
  validateNonNegativeStock,
} from './stock-rules';

describe('Business Rules (R-01 s.d. R-08) & Contoh Data Verification', () => {
  const refDate = new Date('2026-11-23T00:00:00.000Z');
  const warningDays = 10;

  it('R-01 & R-05: Perlengkapan balances and statuses match Contoh Data', () => {
    const cases = [
      {
        name: 'Masker',
        masuk: 100,
        terpakai: 60,
        rusak: 0,
        min: 20,
        expectedSisa: 40,
        expectedStatus: 'Aman',
      },
      {
        name: 'Baking paper',
        masuk: 200,
        terpakai: 120,
        rusak: 5,
        min: 50,
        expectedSisa: 75,
        expectedStatus: 'Aman',
      },
      {
        name: 'Handglove',
        masuk: 100,
        terpakai: 85,
        rusak: 0,
        min: 20,
        expectedSisa: 15,
        expectedStatus: 'Stok menipis',
      },
      {
        name: 'Headcap',
        masuk: 100,
        terpakai: 60,
        rusak: 0,
        min: 20,
        expectedSisa: 40,
        expectedStatus: 'Aman',
      },
    ];

    for (const c of cases) {
      const sisa = calculateStockBalance({
        totalMasuk: c.masuk,
        totalTerpakai: c.terpakai,
        totalRusak: c.rusak,
      });
      expect(sisa).toBe(c.expectedSisa);
      expect(getStockStatus(sisa, c.min)).toBe(c.expectedStatus);
    }
  });

  it('marks empty stock as Habis and includes 10 units above minimum as menipis', () => {
    expect(getStockStatus(0, 20)).toBe('Habis');
    expect(getStockStatus(-1, 20)).toBe('Habis');
    expect(getStockStatus(30, 20)).toBe('Stok menipis');
    expect(getStockStatus(31, 20)).toBe('Aman');
  });

  it('R-01: Supports positive and negative opname adjustments', () => {
    expect(
      calculateStockBalance({
        totalMasuk: 100,
        totalTerpakai: 60,
        totalRusak: 0,
        totalPenyesuaian: -5,
      }),
    ).toBe(35);
    expect(
      calculateStockBalance({
        totalMasuk: 100,
        totalTerpakai: 60,
        totalRusak: 0,
        totalPenyesuaian: 10,
      }),
    ).toBe(50);
  });

  it('R-02: Rejects usage/adjustment that would result in negative stock', () => {
    const result = validateNonNegativeStock(11, -20);
    expect(result.valid).toBe(false);
    expect(result.nextBalance).toBe(-9);

    const validResult = validateNonNegativeStock(15, -15);
    expect(validResult.valid).toBe(true);
    expect(validResult.nextBalance).toBe(0);
  });

  it('R-03: Calculates expiry date = production date + shelf life days', () => {
    const expiry = calculateExpiryDate('2026-11-23', 30);
    expect(expiry.toISOString().slice(0, 10)).toBe('2026-12-23');
  });

  it('R-04: Batch statuses match Contoh Data (23 Nov 2026, warning 10 days)', () => {
    const expired = calculateBatchStatus(
      25,
      '2026-11-14',
      warningDays,
      refDate,
    );
    expect(expired).toEqual({ status: 'Expired', sisaHari: -9 });

    const nearExpiry = calculateBatchStatus(
      90,
      '2026-12-01',
      warningDays,
      refDate,
    );
    expect(nearExpiry).toEqual({ status: 'Mendekati expired', sisaHari: 8 });

    const safe = calculateBatchStatus(100, '2026-12-16', warningDays, refDate);
    expect(safe).toEqual({ status: 'Aman', sisaHari: 23 });

    // Even if expired date has passed, sisa = 0 must be "Habis"
    const emptyPastExpiry = calculateBatchStatus(
      0,
      '2026-11-10',
      warningDays,
      refDate,
    );
    expect(emptyPastExpiry.status).toBe('Habis');

    const empty = calculateBatchStatus(0, '2026-12-20', warningDays, refDate);
    expect(empty).toEqual({ status: 'Habis', sisaHari: 27 });
  });

  it('R-08: FEFO sorts batches by earliest expiry date first', () => {
    const sorted = sortBatchesFefo([
      { kode_batch: 'CKJ-261116-01', tanggal_expired: '2026-12-16' },
      { kode_batch: 'CKJ-261015-01', tanggal_expired: '2026-11-14' },
      { kode_batch: 'CKJ-261101-01', tanggal_expired: '2026-12-01' },
    ]);
    expect(sorted.map((b) => b.kode_batch)).toEqual([
      'CKJ-261015-01',
      'CKJ-261101-01',
      'CKJ-261116-01',
    ]);
  });
});
