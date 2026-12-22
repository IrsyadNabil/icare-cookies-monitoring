import { BadRequestException, ConflictException } from '@nestjs/common';
import { DemoStore } from '../common/demo-store';
import { PrismaService } from '../prisma/prisma.service';
import { PerlengkapanService } from './perlengkapan.service';

describe('PerlengkapanService (F-01 s.d. F-05)', () => {
  let service: PerlengkapanService;

  beforeEach(() => {
    const prismaMock = { useDemoMode: true } as unknown as PrismaService;
    const demoStore = new DemoStore();
    service = new PerlengkapanService(prismaMock, demoStore);
  });

  it('returns monitoring balances matching Contoh Data', async () => {
    const res = await service.getMonitoring();
    expect(res.summary).toEqual({
      totalJenis: 4,
      stokMenipis: 1,
      stokAman: 3,
    });

    const handglove = res.items.find((i) => i.kode_perlengkapan === 'HGL-01');
    expect(handglove?.sisa).toBe(15);
    expect(handglove?.status).toBe('Stok menipis');
  });

  it('F-02: createMasuk increases balance and updates status from menipis to Aman', async () => {
    await service.createMasuk({
      kode_perlengkapan: 'HGL-01',
      jumlah: 10,
      tanggal: '2026-11-24',
      catatan: 'Restok handglove',
    });

    const res = await service.getMonitoring();
    const handglove = res.items.find((i) => i.kode_perlengkapan === 'HGL-01');
    expect(handglove?.sisa).toBe(25);
    expect(handglove?.status).toBe('Aman');
  });

  it('R-02 & R-10: createPenyesuaian rejects negative resulting stock and empty alasan', async () => {
    await expect(
      service.createPenyesuaian({
        kode_perlengkapan: 'HGL-01',
        selisih: -20,
        alasan: 'Tes stok kurang',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createPenyesuaian({
        kode_perlengkapan: 'HGL-01',
        selisih: -5,
        alasan: ' ',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('F-01: createMaster rejects duplicate kode_perlengkapan', async () => {
    await expect(
      service.createMaster({
        kode_perlengkapan: 'MSK-01',
        nama_perlengkapan: 'Masker duplikat',
        kategori: 'APD/higiene',
        satuan: 'pcs',
        stok_minimum: 10,
      }),
    ).rejects.toThrow(ConflictException);
  });
});
