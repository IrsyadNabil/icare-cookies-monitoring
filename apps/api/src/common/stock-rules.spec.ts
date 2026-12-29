import {
  calculateBatchStatus,
  calculateExpiryDate,
  calculateStockBalance,
  compareLotsFefo,
  getStockStatus,
  hitungSaldoLangsungLot,
  hitungSisaLot,
  roundStock,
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

  it('marks empty stock as Habis and sisa < stok minimum as Stok menipis', () => {
    expect(getStockStatus(0, 20)).toBe('Habis');
    expect(getStockStatus(-1, 20)).toBe('Habis');
    expect(getStockStatus(19, 20)).toBe('Stok menipis');
    expect(getStockStatus(20, 20)).toBe('Aman');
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

  it('roundStock & hitungSaldoLangsungLot handle decimal quantities safely', () => {
    expect(roundStock(0.1 + 0.2)).toBe(0.3);
    expect(roundStock(1.2 + 0.8)).toBe(2);
    expect(hitungSaldoLangsungLot(2, 1.2 + 0.8)).toBe(0);
    expect(hitungSaldoLangsungLot(2, 1.1)).toBe(0.9);
  });

  it('compareLotsFefo sorts deterministically by expiry, entry date, then id', () => {
    const lots = [
      { id: 4, tanggal: '2026-12-01', jumlah: 10, tgl_kedaluwarsa: null },
      { id: 3, tanggal: '2026-12-02', jumlah: 10, tgl_kedaluwarsa: '2027-01-10' },
      { id: 2, tanggal: '2026-12-01', jumlah: 10, tgl_kedaluwarsa: '2027-01-10' },
      { id: 1, tanggal: '2026-12-01', jumlah: 10, tgl_kedaluwarsa: '2027-01-10' },
      { id: 5, tanggal: '2026-12-05', jumlah: 10, tgl_kedaluwarsa: '2026-12-31' },
    ];
    expect([...lots].sort(compareLotsFefo).map((l) => l.id)).toEqual([
      5, 1, 2, 3, 4,
    ]);
  });

  it('hitungSisaLot deducts explicit idLot first on same date and applies FEFO for untracked usage', () => {
    const lots = [
      { id: 1, tanggal: '2026-12-01', jumlah: 5, tgl_kedaluwarsa: '2027-01-10' },
      { id: 2, tanggal: '2026-12-01', jumlah: 10, tgl_kedaluwarsa: '2027-02-10' },
    ];
    // Pada tanggal sama: pemakaian eksplisit LOT-2 (4 kg) & pemakaian tanpa lot (3 kg)
    // LOT-2 berkurang 4 kg (sisa 6 kg), FEFO mengurangi LOT-1 sebanyak 3 kg (sisa 2 kg).
    const sisa = hitungSisaLot(
      lots,
      [
        { tanggal: '2026-12-10', jumlah: 3, idLot: null },
        { tanggal: '2026-12-10', jumlah: 4, idLot: 2 },
      ],
      [],
    );
    expect(sisa.get(1)).toBe(2);
    expect(sisa.get(2)).toBe(6);
  });

  it('hitungSisaLot skips expired lots for normal usage and targets expired lots for disposal adjustment', () => {
    const lots = [
      { id: 1, tanggal: '2026-11-01', jumlah: 10, tgl_kedaluwarsa: '2026-11-15' },
      { id: 2, tanggal: '2026-11-10', jumlah: 20, tgl_kedaluwarsa: '2027-01-15' },
    ];
    const sisa = hitungSisaLot(
      lots,
      [{ tanggal: '2026-11-20', jumlah: 5, idLot: null }],
      [{ tanggal: '2026-11-21', selisih: -4, alasan: 'Pemusnahan bahan kedaluwarsa' }],
    );
    expect(sisa.get(1)).toBe(6);
    expect(sisa.get(2)).toBe(15);
  });
});
