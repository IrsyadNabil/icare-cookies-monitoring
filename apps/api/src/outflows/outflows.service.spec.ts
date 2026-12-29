import { DemoStore } from '../common/demo-store';
import { OutflowsService } from './outflows.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('OutflowsService (mode demo)', () => {
  let demo: DemoStore;
  let service: OutflowsService;
  const base = { tanggal: '2026-11-23', kode_batch: 'CKJ-261101-01', tujuan: 'penjualan' };

  beforeEach(() => {
    demo = new DemoStore();
    service = new OutflowsService({ useDemoMode: true } as PrismaService, demo);
  });

  it('menolak jumlah yang melebihi sisa batch (R-02)', async () => {
    await expect(service.create({ ...base, jumlah: 100 }, 2)).rejects.toThrow('sisa batch (90 pcs)');
  });

  it('mengurangi sisa batch setelah produk keluar dicatat', async () => {
    await service.create({ ...base, jumlah: 5 }, 2);
    const b = (await service.listBatches('2026-11-23')).find((x) => x.kode_batch === base.kode_batch);
    expect(b?.sisa).toBe(85);
  });

  it('menolak tanggal sebelum produksi atau tidak valid', async () => {
    await expect(service.create({ ...base, jumlah: 1, tanggal: '2026-10-31' }, 2)).rejects.toThrow('sebelum produksi');
    await expect(service.create({ ...base, jumlah: 1, tanggal: '2026-13-01' }, 2)).rejects.toThrow('Tanggal');
  });

  it('menolak tujuan di luar daftar', async () => {
    await expect(service.create({ ...base, jumlah: 1, tujuan: 'jual' }, 2)).rejects.toThrow('Tujuan');
  });

  it('mengurutkan batch dengan expired terdekat paling atas (R-08)', async () => {
    const rows = await service.listBatches('2026-11-23');
    expect(rows.map((r) => r.kode_batch)[0]).toBe('CKJ-261015-01');
  });

  it('batch yang sudah habis berstatus Habis', async () => {
    const rows = await service.listBatches('2026-11-23');
    expect(rows.find((r) => r.kode_batch === 'CKJ-261120-01')?.status).toBe('Habis');
  });

  it('menolak penjualan/sampel/hibah untuk batch kedaluwarsa dan mengizinkan rusak sampai Habis', async () => {
    for (const tujuan of ['penjualan', 'sampel', 'hibah']) {
      await expect(
        service.create(
          {
            tanggal: '2026-11-23',
            kode_batch: 'CKJ-261015-01',
            jumlah: 5,
            tujuan,
          },
          2,
        ),
      ).rejects.toThrow('kedaluwarsa');
    }

    await service.create(
      {
        tanggal: '2026-11-23',
        kode_batch: 'CKJ-261015-01',
        jumlah: 25,
        tujuan: 'rusak',
        keterangan: 'Pemusnahan produk kedaluwarsa',
      },
      2,
    );

    const b = (await service.listBatches('2026-11-23')).find(
      (x) => x.kode_batch === 'CKJ-261015-01',
    );
    expect(b?.sisa).toBe(0);
    expect(b?.status).toBe('Habis');
  });
});
