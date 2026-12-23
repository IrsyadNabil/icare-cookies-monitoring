import { DemoStore } from '../common/demo-store';
import type { PrismaService } from '../prisma/prisma.service';
import { toPdf, toXlsx } from './export';
import { ReportsService } from './reports.service';

describe('ReportsService (mode demo)', () => {
  const service = new ReportsService(
    { useDemoMode: true } as PrismaService,
    new DemoStore(),
  );

  it('kartu stok berisi riwayat dengan sisa berjalan (R-A)', async () => {
    const { baris } = await service.build('kartu-stok', { item: 'TPG-01' });
    expect(baris.map((b) => b.sisa)).toEqual([50, 37.5, 27.5, 17.5]);
  });

  it('kartu stok per periode diawali saldo awal', async () => {
    const { baris } = await service.build('kartu-stok', {
      item: 'TPG-01',
      from: '2026-11-01',
      to: '2026-11-10',
    });
    expect(baris.map((b) => [b.keterangan, b.sisa])).toEqual([
      ['Saldo awal', 37.5],
      ['Batch CKJ-261101-01', 27.5],
    ]);
  });

  it('ketertelusuran menampilkan lot bahan (D-09)', async () => {
    const j = await service.jejak('CKJ-261015-01');
    expect(
      j.material.find((m) => m.kode_material === 'TPG-01')?.lot?.no_lot,
    ).toBe('LOT-TPG-01');
    expect(j.material.find((m) => m.jenis === 'kemasan')?.lot).toBeNull();
  });

  it('rekap produk keluar bisa difilter tujuan (R-D)', async () => {
    const { baris } = await service.build('produk-keluar', {
      tujuan: 'sampel',
    });
    expect(baris.reduce((a, b) => a + Number(b.jumlah), 0)).toBe(20);
  });

  it('menolak jenis laporan yang tidak dikenal', async () => {
    await expect(service.build('lain', {})).rejects.toThrow('tidak dikenal');
  });

  it('ekspor menghasilkan file Excel dan PDF', async () => {
    const report = await service.build('stok-expired', {});
    expect((await toXlsx(report)).subarray(0, 2).toString()).toBe('PK');
    expect((await toPdf(report)).subarray(0, 4).toString()).toBe('%PDF');
  });

  it('kartu stok bisa difilter per jenis material', async () => {
    const r = await service.build('kartu-stok', { kategori: 'label' });
    expect(r.baris.length).toBeGreaterThan(0);
    expect(r.baris.every((b) => b.jenis === 'label')).toBe(true);
  });
});
