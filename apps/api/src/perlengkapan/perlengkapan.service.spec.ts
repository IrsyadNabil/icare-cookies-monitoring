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
      stokHabis: 0,
      stokAman: 3,
    });

    const handglove = res.items.find((i) => i.kode_perlengkapan === 'HGL-01');
    expect(handglove?.sisa).toBe(15);
    expect(handglove?.status).toBe('Stok menipis');
  });

  it('F-02: createMasuk keeps status menipis while stock is within 10 units of minimum', async () => {
    await service.createMasuk({
      kode_perlengkapan: 'HGL-01',
      jumlah: 10,
      tanggal: '2026-11-24',
      catatan: 'Restok handglove',
    });

    const res = await service.getMonitoring();
    const handglove = res.items.find((i) => i.kode_perlengkapan === 'HGL-01');
    expect(handglove?.sisa).toBe(25);
    expect(handglove?.status).toBe('Stok menipis');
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

  it('blocks deleting linked masters and removes unused masters', async () => {
    await expect(service.deleteMaster('MSK-01')).rejects.toThrow(
      ConflictException,
    );

    await service.createMaster({
      kode_perlengkapan: 'TEST-01',
      nama_perlengkapan: 'Barang uji',
      kategori: 'Pendukung produksi',
      satuan: 'pcs',
      stok_minimum: 1,
    });
    await expect(service.deleteMaster('TEST-01')).resolves.toEqual({
      kode_perlengkapan: 'TEST-01',
      deleted: true,
    });
  });

  it('allows deleting a receipt only when the remaining stock stays non-negative', async () => {
    const before = (await service.getMonitoring()).items.find(
      (item) => item.kode_perlengkapan === 'HGL-01',
    )?.sisa;
    const created = await service.createMasuk({
      kode_perlengkapan: 'HGL-01',
      jumlah: 2,
    });

    await service.deleteMasuk(created.id);
    const after = (await service.getMonitoring()).items.find(
      (item) => item.kode_perlengkapan === 'HGL-01',
    )?.sisa;
    expect(after).toBe(before);
  });

  it('allows deleting an adjustment when removing it does not make stock negative', async () => {
    const created = await service.createPenyesuaian({
      kode_perlengkapan: 'HGL-01',
      selisih: 2,
      alasan: 'Koreksi uji',
    });

    await expect(service.deletePenyesuaian(created.id)).resolves.toEqual({
      id: created.id,
      deleted: true,
    });
  });

  it('rejects deleting receipts or adjustments that would leave a negative balance', async () => {
    await service.createMaster({
      kode_perlengkapan: 'UJI-01',
      nama_perlengkapan: 'Barang uji',
      kategori: 'Pendukung produksi',
      satuan: 'pcs',
      stok_minimum: 1,
    });
    const receipt = await service.createMasuk({
      kode_perlengkapan: 'UJI-01',
      jumlah: 5,
    });
    await service.createPenyesuaian({
      kode_perlengkapan: 'UJI-01',
      selisih: -4,
      alasan: 'Koreksi stok',
    });
    await expect(service.deleteMasuk(receipt.id)).rejects.toThrow(
      ConflictException,
    );

    await service.createMaster({
      kode_perlengkapan: 'UJI-02',
      nama_perlengkapan: 'Barang uji 2',
      kategori: 'Pendukung produksi',
      satuan: 'pcs',
      stok_minimum: 1,
    });
    const positiveAdjustment = await service.createPenyesuaian({
      kode_perlengkapan: 'UJI-02',
      selisih: 5,
      alasan: 'Koreksi awal',
    });
    await service.createPenyesuaian({
      kode_perlengkapan: 'UJI-02',
      selisih: -3,
      alasan: 'Koreksi lanjutan',
    });
    await expect(
      service.deletePenyesuaian(positiveAdjustment.id),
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

  it('rejects invalid tanggal format in createMasuk and createPenyesuaian', async () => {
    await expect(
      service.createMasuk({
        kode_perlengkapan: 'HGL-01',
        jumlah: 5,
        tanggal: 'invalid-date',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createMasuk({
        kode_perlengkapan: 'HGL-01',
        jumlah: 5,
        tanggal: '2026-02-30',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createPenyesuaian({
        kode_perlengkapan: 'HGL-01',
        selisih: 2,
        alasan: 'Uji tanggal salah',
        tanggal: '2026-13-01',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('restores a soft-deleted master perlengkapan when re-created in DB mode', async () => {
    const deletedAt = new Date('2026-12-20T00:00:00.000Z');
    const txMock = {
      masterPerlengkapan: {
        findUnique: jest.fn().mockResolvedValue({
          kode_perlengkapan: 'APR-01',
          nama_perlengkapan: 'Apron lama',
          kategori: 'APD/higiene',
          satuan: 'pcs',
          stok_minimum: 5,
          deleted_at: deletedAt,
          deleted_by: 2,
        }),
        update: jest.fn().mockResolvedValue({
          kode_perlengkapan: 'APR-01',
          nama_perlengkapan: 'Apron baru',
          kategori: 'APD/higiene',
          satuan: 'pcs',
          stok_minimum: 10,
          deleted_at: null,
          deleted_by: null,
        }),
      },
      logAktivitas: { create: jest.fn().mockResolvedValue({ id: 1 }) },
    };
    const dbPrisma = {
      useDemoMode: false,
      masterPerlengkapan: txMock.masterPerlengkapan,
      $transaction: jest.fn(async (cb: (tx: typeof txMock) => unknown) =>
        cb(txMock),
      ),
    } as unknown as PrismaService;
    const dbService = new PerlengkapanService(dbPrisma, new DemoStore());

    const result = await dbService.createMaster(
      {
        kode_perlengkapan: 'APR-01',
        nama_perlengkapan: 'Apron baru',
        kategori: 'APD/higiene',
        satuan: 'pcs',
        stok_minimum: 10,
      },
      1,
    );

    expect(txMock.masterPerlengkapan.update).toHaveBeenCalledWith({
      where: { kode_perlengkapan: 'APR-01' },
      data: {
        nama_perlengkapan: 'Apron baru',
        kategori: 'APD/higiene',
        satuan: 'pcs',
        stok_minimum: 10,
        deleted_at: null,
        deleted_by: null,
      },
    });
    expect(txMock.logAktivitas.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pengguna: 1,
          aksi: 'TAMBAH_MASTER_PERLENGKAPAN',
        }),
      }),
    );
    expect(result.nama_perlengkapan).toBe('Apron baru');
    expect(result.stok_minimum).toBe(10);
  });
});
