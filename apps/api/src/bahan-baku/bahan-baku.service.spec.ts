import { BadRequestException, ConflictException } from '@nestjs/common';
import type { AuthUser } from '@cookies/shared';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { AuthenticatedGuard } from '../auth/guards/authenticated.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { DemoStore } from '../common/demo-store';
import { PrismaService } from '../prisma/prisma.service';
import { BahanBakuController } from './bahan-baku.controller';
import { BahanBakuService } from './bahan-baku.service';

describe('BahanBakuService & BahanBakuController (A-01 s.d. A-12)', () => {
  let service: BahanBakuService;
  let controller: BahanBakuController;

  beforeEach(() => {
    const prismaMock = { useDemoMode: true } as unknown as PrismaService;
    const demoStore = new DemoStore();
    service = new BahanBakuService(prismaMock, demoStore);
    controller = new BahanBakuController(service);
  });

  it('A-10: returns monitoring balances matching Contoh Data', async () => {
    const res = await service.getMonitoring({ referenceDate: '2026-11-23' });
    expect(res.summary.totalJenis).toBe(5);

    const byKode = new Map(res.items.map((i) => [i.kode_bahan, i]));
    expect(byKode.get('TPG-01')?.sisa).toBe(17.5);
    expect(byKode.get('GLA-01')?.sisa).toBe(11);
    expect(byKode.get('MRG-01')?.sisa).toBe(7.5);
    expect(byKode.get('TLR-01')?.sisa).toBe(10);
    expect(byKode.get('CHP-01')?.sisa).toBe(3.5);

    expect(byKode.get('TLR-01')?.expiry_status).toBe('mendekati');
  });

  it('A-01, A-06, A-08: createMasuk adds stock with lot, sangrai, and expiry', async () => {
    const created = await service.createMasuk({
      kode_bahan: 'TPG-01',
      jumlah: 5.5,
      tanggal: '2026-11-24',
      sumber: 'Hasil penepungan KWT',
      no_lot: 'LOT-24B',
      tgl_sangrai: '2026-11-23',
      catatan: 'Kering optimal',
    });

    expect(created.jumlah).toBe(5.5);
    expect(created.no_lot).toBe('LOT-24B');
    expect(created.tgl_sangrai).toBe('2026-11-23');

    const res = await service.getMonitoring();
    const tepung = res.items.find((i) => i.kode_bahan === 'TPG-01');
    expect(tepung?.total_masuk).toBe(55.5);
    expect(tepung?.sisa).toBe(23);
  });

  it('A-05, R-02, R-10: createPenyesuaian enforces non-negative stock and required alasan', async () => {
    await expect(
      service.createPenyesuaian({
        kode_bahan: 'CHP-01',
        selisih: -10,
        alasan: 'Tes negatif',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createPenyesuaian({
        kode_bahan: 'GLA-01',
        selisih: -2,
        alasan: ' ',
      }),
    ).rejects.toThrow(BadRequestException);

    const adj = await service.createPenyesuaian({
      kode_bahan: 'GLA-01',
      selisih: -7,
      alasan: 'Susut timbangan gudang',
    });
    expect(adj.sisa_baru).toBe(4);

    const res = await service.getMonitoring();
    const gula = res.items.find((i) => i.kode_bahan === 'GLA-01');
    expect(gula?.status).toBe('Stok menipis');
  });

  it('A-07: createMaster creates new item and rejects duplicates', async () => {
    await expect(
      service.createMaster({
        kode_bahan: 'TPG-01',
        nama_bahan: 'Duplikat',
        satuan: 'kg',
        stok_minimum: 5,
      }),
    ).rejects.toThrow(ConflictException);

    const created = await service.createMaster({
      kode_bahan: 'SSB-01',
      nama_bahan: 'Susu bubuk',
      satuan: 'kg',
      stok_minimum: 2,
    });
    expect(created.kode_bahan).toBe('SSB-01');

    const detail = await service.getDetail('SSB-01');
    expect(detail.summary.sisa).toBe(0);
    expect(detail.summary.status).toBe('Habis');
  });

  it('blocks deleting an inbound lot referenced by production and deletes an unused lot', async () => {
    await expect(service.deleteMasuk(1)).rejects.toThrow(ConflictException);

    const created = await service.createMasuk({
      kode_bahan: 'TLR-01',
      jumlah: 2,
      sumber: 'Pembelian',
    });
    await expect(service.deleteMasuk(created.id)).resolves.toEqual({
      id: created.id,
      deleted: true,
    });
  });

  it('rejects deleting receipts or adjustments that would leave a negative balance', async () => {
    await service.createMaster({
      kode_bahan: 'UJI-01',
      nama_bahan: 'Bahan uji',
      satuan: 'kg',
      stok_minimum: 1,
    });
    const receipt = await service.createMasuk({
      kode_bahan: 'UJI-01',
      jumlah: 5,
      sumber: 'Pembelian',
    });
    await service.createPenyesuaian({
      kode_bahan: 'UJI-01',
      selisih: -4,
      alasan: 'Koreksi stok',
    });
    await expect(service.deleteMasuk(receipt.id)).rejects.toThrow(
      ConflictException,
    );

    await service.createMaster({
      kode_bahan: 'UJI-02',
      nama_bahan: 'Bahan uji 2',
      satuan: 'kg',
      stok_minimum: 1,
    });
    const positiveAdjustment = await service.createPenyesuaian({
      kode_bahan: 'UJI-02',
      selisih: 5,
      alasan: 'Koreksi awal',
    });
    await service.createPenyesuaian({
      kode_bahan: 'UJI-02',
      selisih: -3,
      alasan: 'Koreksi lanjutan',
    });
    await expect(
      service.deletePenyesuaian(positiveAdjustment.id),
    ).rejects.toThrow(ConflictException);
  });

  it('blocks deleting a master with history and allows deleting an unused master', async () => {
    await expect(service.deleteMaster('TPG-01')).rejects.toThrow(
      ConflictException,
    );

    await service.createMaster({
      kode_bahan: 'SSB-02',
      nama_bahan: 'Susu bubuk',
      satuan: 'kg',
      stok_minimum: 1,
    });
    await expect(service.deleteMaster('SSB-02')).resolves.toEqual({
      kode_bahan: 'SSB-02',
      deleted: true,
    });
  });

  it('R-11: getDetail orders FEFO lots by earliest expiry', async () => {
    await service.createMasuk({
      kode_bahan: 'TLR-01',
      jumlah: 10,
      tanggal: '2026-11-24',
      sumber: 'Pembelian baru',
      tgl_kedaluwarsa: '2027-01-15',
    });

    const detail = await service.getDetail('TLR-01');
    expect(detail.fefo_lots).toHaveLength(2);
    expect(detail.fefo_lots[0].tgl_kedaluwarsa).toBe('2026-11-30');
    expect(detail.fefo_lots[1].tgl_kedaluwarsa).toBe('2027-01-15');
  });

  it('E-01: controller uses session guards, role metadata, and ignores spoofed dicatat_oleh', async () => {
    const classGuards = Reflect.getMetadata(
      '__guards__',
      BahanBakuController,
    ) as unknown[];
    expect(classGuards).toEqual([AuthenticatedGuard, RolesGuard]);

    expect(
      Reflect.getMetadata(ROLES_KEY, BahanBakuController.prototype.createMaster),
    ).toEqual(['ADMIN']);
    expect(
      Reflect.getMetadata(
        ROLES_KEY,
        BahanBakuController.prototype.createPenyesuaian,
      ),
    ).toEqual(['ADMIN', 'PENGURUS']);
    expect(
      Reflect.getMetadata(ROLES_KEY, BahanBakuController.prototype.createMasuk),
    ).toEqual(['ADMIN', 'OPERATOR', 'PENGURUS']);

    const operator: AuthUser = {
      id: 22,
      nama: 'Operator',
      username: 'operator',
      peran: 'OPERATOR',
      status_aktif: true,
    };
    const created = await controller.createMasuk(
      {
        kode_bahan: 'TPG-01',
        jumlah: 1,
        sumber: 'Pembelian',
        dicatat_oleh: 999,
      },
      operator,
    );
    expect(created.dicatat_oleh).toBe(22);
  });
});
