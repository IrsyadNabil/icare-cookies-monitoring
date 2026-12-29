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
    const { baris } = await service.build('kartu-stok', { item: 'BHN-01' });
    expect(baris.map((b) => b.sisa)).toEqual([50, 37.5, 27.5, 17.5]);
  });

  it('kartu stok per periode diawali saldo awal', async () => {
    const { baris } = await service.build('kartu-stok', {
      item: 'BHN-01',
      from: '2026-11-01',
      to: '2026-11-10',
    });
    expect(baris.map((b) => [b.keterangan, b.sisa])).toEqual([
      ['Saldo awal', 37.5],
      ['Batch CKJ-261101-01', 27.5],
    ]);
  });

  it('ketertelusuran menampilkan lot bahan berdasarkan id_bahan_masuk (D-09)', async () => {
    const j1 = await service.jejak('CKJ-261015-01');
    expect(
      j1.material.find((m) => m.kode_material === 'BHN-01')?.lot?.no_lot,
    ).toBe('LOT-BHN-01');
    expect(
      j1.material.find((m) => m.kode_material === 'BHN-05')?.lot?.tgl_kedaluwarsa,
    ).toBe('2027-03-01');
    expect(j1.material.find((m) => m.jenis === 'kemasan')?.lot).toBeNull();

    // Uji kasus id pemakaian !== id_bahan_masuk
    const j2 = await service.jejak('CKJ-261101-01');
    expect(
      j2.material.find((m) => m.kode_material === 'BHN-01')?.lot?.no_lot,
    ).toBe('LOT-BHN-01');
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

  it('laporan kedaluwarsa-pemusnahan memuat item kedaluwarsa, semua bahan dipisahkan, & semua produk rusak, serta bisa diekspor XLSX/PDF', async () => {
    const demo = new DemoStore();
    demo.penyesuaianStok.push(
      {
        id: 99,
        tanggal: '2026-12-05',
        jenis_item: 'bahan',
        kode_item: 'BHN-04',
        selisih: -10,
        alasan: 'Pemusnahan bahan kedaluwarsa (expired 30 Nov 2026)',
        dicatat_oleh: 1,
      },
      {
        id: 100,
        tanggal: '2026-12-05',
        jenis_item: 'bahan',
        kode_item: 'BHN-02',
        selisih: -1,
        alasan: 'Dipisahkan karena basi',
        dicatat_oleh: 1,
      },
    );
    demo.produkKeluar.push({
      id: 101,
      tanggal: '2026-12-05',
      kode_batch: 'CKJ-261116-01',
      jumlah: 5,
      tujuan: 'rusak',
      keterangan: null,
      dicatat_oleh: 1,
    });
    const svc = new ReportsService({ useDemoMode: true } as PrismaService, demo);
    const report = await svc.build('kedaluwarsa-pemusnahan', {
      tanggal_acuan: '2026-12-05',
    });
    expect(report.judul).toBe('Kedaluwarsa & pemusnahan');
    expect(
      report.baris.some(
        (b) =>
          b.kategori === 'Bahan baku' &&
          b.kode === 'BHN-04' &&
          b.status === 'Dipisahkan / Dimusnahkan' &&
          b.jumlah === 10 &&
          String(b.keterangan).includes('tanggal kedaluwarsa'),
      ),
    ).toBe(true);
    expect(
      report.baris.some(
        (b) =>
          b.kategori === 'Bahan baku' &&
          b.kode === 'BHN-02' &&
          b.status === 'Dipisahkan / Dimusnahkan' &&
          b.jumlah === 1,
      ),
    ).toBe(true);
    expect(
      report.baris.some(
        (b) =>
          b.kategori === 'Produk jadi' &&
          b.kode === 'CKJ-261116-01' &&
          b.status === 'Dimusnahkan (Rusak)' &&
          b.jumlah === 5 &&
          b.keterangan === 'Pemusnahan produk rusak',
      ),
    ).toBe(true);
    // Pada tanggal sama (2026-12-05), id 101 tampil lebih dulu daripada id 100 dan id 99
    const disposedOnDec5 = report.baris
      .filter((b) => b.tanggal === '2026-12-05')
      .map((b) => b.kode);
    expect(disposedOnDec5).toEqual([
      'CKJ-261116-01',
      'BHN-02',
      'BHN-04',
    ]);
    expect(
      report.baris.some(
        (b) =>
          b.kategori === 'Produk jadi' &&
          b.kode === 'CKJ-261015-01' &&
          b.status === 'Belum dimusnahkan',
      ),
    ).toBe(true);
    expect((await toXlsx(report)).subarray(0, 2).toString()).toBe('PK');
    expect((await toPdf(report)).subarray(0, 4).toString()).toBe('%PDF');
  });
});
