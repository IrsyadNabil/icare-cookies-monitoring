import { formatSuffixUkuran } from '@cookies/shared';
import {
  calculateBatchStatus,
  calculateExpiredDate,
  calculateRemainingDays,
  formatKodeBatch,
  getKodeBatchPrefix,
} from './batches.utils';

describe('batches.utils', () => {
  it('calculates expired date from tanggal_produksi + masa_simpan_hari (R-03)', () => {
    const prodDate = new Date(Date.UTC(2026, 9, 15)); // 2026-10-15
    const expired = calculateExpiredDate(prodDate, 30);
    expect(expired.toISOString().slice(0, 10)).toBe('2026-11-14');
  });

  it('calculates remaining days relative to reference date', () => {
    const refDate = new Date(Date.UTC(2026, 10, 23)); // 2026-11-23
    expect(
      calculateRemainingDays(new Date(Date.UTC(2026, 10, 14)), refDate),
    ).toBe(-9);
    expect(
      calculateRemainingDays(new Date(Date.UTC(2026, 11, 1)), refDate),
    ).toBe(8);
    expect(
      calculateRemainingDays(new Date(Date.UTC(2026, 11, 16)), refDate),
    ).toBe(23);
  });

  it('computes batch status matching requirement.md Contoh Data (R-04)', () => {
    const refDate = new Date(Date.UTC(2026, 10, 23)); // 2026-11-23
    const batasHari = 10;

    expect(
      calculateBatchStatus(
        25,
        new Date(Date.UTC(2026, 10, 14)),
        batasHari,
        refDate,
      ),
    ).toBe('Expired');
    expect(
      calculateBatchStatus(
        90,
        new Date(Date.UTC(2026, 11, 1)),
        batasHari,
        refDate,
      ),
    ).toBe('Mendekati expired');
    expect(
      calculateBatchStatus(
        100,
        new Date(Date.UTC(2026, 11, 16)),
        batasHari,
        refDate,
      ),
    ).toBe('Aman');
    expect(
      calculateBatchStatus(
        0,
        new Date(Date.UTC(2026, 11, 20)),
        batasHari,
        refDate,
      ),
    ).toBe('Habis');
  });

  it('formats kode_batch and prefix according to R-06', () => {
    const prodDate = new Date(Date.UTC(2026, 10, 28)); // 2026-11-28
    expect(getKodeBatchPrefix(prodDate)).toBe('CKJ-261128-');
    expect(formatKodeBatch(prodDate, 1)).toBe('CKJ-261128-01');
    expect(formatKodeBatch(prodDate, 12)).toBe('CKJ-261128-12');
  });

  it('formats packaging size suffix cleanly', () => {
    expect(formatSuffixUkuran('Kemasan 250 g')).toBe('250G');
    expect(formatSuffixUkuran('Cookies jagung 500 g')).toBe('500G');
    expect(formatSuffixUkuran('Cookies jagung 1 kg')).toBe('1KG');
    expect(formatSuffixUkuran('Kemasan tanpa berat')).toBeNull();
  });
});
