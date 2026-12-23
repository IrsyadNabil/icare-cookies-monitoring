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

  it('rejects decimal quantities for countable units like pcs', async () => {
    await expect(
      service.createMasuk({
        kode_perlengkapan: 'HGL-01',
        jumlah: 1.5,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createPenyesuaian({
        kode_perlengkapan: 'HGL-01',
        selisih: -0.5,
        alasan: 'Cek angka desimal pcs',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createMaster({
        kode_perlengkapan: 'APR-01',
        nama_perlengkapan: 'Apron',
        kategori: 'APD/higiene',
        satuan: 'pcs',
        stok_minimum: 2.5,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.updateMaster('MSK-01', {
        stok_minimum: 10.5,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('allows decimal quantities for measurement units like meter and kg', async () => {
    const masuk = await service.createMasuk({
      kode_perlengkapan: 'BKP-01',
      jumlah: 2.5,
      tanggal: '2026-11-24',
    });
    expect(masuk.jumlah).toBe(2.5);

    const adj = await service.createPenyesuaian({
      kode_perlengkapan: 'BKP-01',
      selisih: -0.5,
      alasan: 'Potongan baking paper terpakai',
    });
    expect(adj.selisih).toBe(-0.5);

    const created = await service.createMaster({
      kode_perlengkapan: 'TPL-01',
      nama_perlengkapan: 'Tepung pembersih loyang',
      kategori: 'pendukung produksi',
      satuan: 'kg',
      stok_minimum: 1.5,
    });
    expect(created.stok_minimum).toBe(1.5);
  });
});
