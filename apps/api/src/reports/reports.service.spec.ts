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

describe('ReportsService (multi-varian HasilKemasanBatch)', () => {
  function createMockPrisma() {
    const db = {
      masterBahan: [
        {
          kode_bahan: 'BHN-01',
          nama_bahan: 'Tepung jagung',
          satuan: 'kg',
          stok_minimum: 5,
          deleted_at: null,
        },
        {
          kode_bahan: 'BHN-OLD',
          nama_bahan: 'Bahan lama',
          satuan: 'kg',
          stok_minimum: 1,
          deleted_at: new Date('2026-12-01T00:00:00Z'),
        },
      ],
      masterKemasan: [
        {
          kode_kemasan: 'KMS-250',
          nama_ukuran: 'Kemasan 250 g',
          satuan: 'pcs',
          stok_minimum: 10,
          deleted_at: null,
        },
        {
          kode_kemasan: 'KMS-500',
          nama_ukuran: 'Kemasan 500 g',
          satuan: 'pcs',
          stok_minimum: 10,
          deleted_at: null,
        },
      ],
      masterLabel: [],
      masterPerlengkapan: [],
      bahanMasuk: [
        {
          id: 1,
          kode_bahan: 'BHN-01',
          tanggal: new Date('2026-11-01T00:00:00Z'),
          jumlah: 20,
          no_lot: 'LOT-01',
          tgl_sangrai: new Date('2026-10-30T00:00:00Z'),
          tgl_kedaluwarsa: new Date('2027-03-01T00:00:00Z'),
        },
      ],
      kemasanMasuk: [],
      labelMasuk: [],
      perlengkapanMasuk: [],
      pemakaianMaterialBatch: [
        {
          id: 10,
          kode_batch: 'CKJ-261231-02',
          jenis: 'bahan',
          kode_material: 'BHN-01',
          id_bahan_masuk: 1,
          jumlah_terpakai: 3,
          jumlah_rusak: 0,
        },
      ],
      penyesuaianStok: [],
      batchProduksi: [
        {
          kode_batch: 'CKJ-261231-02',
          kode_produk: 'CKJ-250',
          produk: { nama_produk: 'Cookies jagung 250 g' },
          jumlah_diproduksi: 10,
          jumlah_reject: 0,
          tanggal_produksi: new Date('2026-11-01T00:00:00Z'),
          tanggal_expired: new Date('2026-12-01T00:00:00Z'),
          pelaksana: 'Operator',
          // Sengaja urutan terbalik (500 g dulu) untuk memastikan sorting berat naik
          hasil_kemasan: [
            {
              id: 202,
              kode_produk: 'CKJ-500',
              kode_kemasan: 'KMS-500',
              jumlah_kemasan: 2,
              produk: { nama_produk: 'Cookies jagung 500 g' },
            },
            {
              id: 201,
              kode_produk: 'CKJ-250',
              kode_kemasan: 'KMS-250',
              jumlah_kemasan: 8,
              produk: { nama_produk: 'Cookies jagung 250 g' },
            },
          ],
        },
      ],
      produkKeluar: [
        {
          id: 301,
          tanggal: new Date('2026-11-10T00:00:00Z'),
          kode_batch: 'CKJ-261231-02',
          jumlah: 3,
          tujuan: 'penjualan',
          keterangan: 'Toko A',
          id_hasil_kemasan: 201,
          hasilKemasan: {
            id: 201,
            kode_produk: 'CKJ-250',
            produk: { nama_produk: 'Cookies jagung 250 g' },
          },
        },
        {
          id: 302,
          tanggal: new Date('2026-12-05T00:00:00Z'),
          kode_batch: 'CKJ-261231-02',
          jumlah: 1,
          tujuan: 'rusak',
          keterangan: null,
          id_hasil_kemasan: 202,
          hasilKemasan: {
            id: 202,
            kode_produk: 'CKJ-500',
            produk: { nama_produk: 'Cookies jagung 500 g' },
          },
        },
      ],
      logAktivitas: [],
    };
    return {
      useDemoMode: false,
      masterBahan: { findMany: async () => db.masterBahan },
      masterKemasan: { findMany: async () => db.masterKemasan },
      masterLabel: { findMany: async () => db.masterLabel },
      masterPerlengkapan: { findMany: async () => db.masterPerlengkapan },
      bahanMasuk: { findMany: async () => db.bahanMasuk },
      kemasanMasuk: { findMany: async () => db.kemasanMasuk },
      labelMasuk: { findMany: async () => db.labelMasuk },
      perlengkapanMasuk: { findMany: async () => db.perlengkapanMasuk },
      pemakaianMaterialBatch: { findMany: async () => db.pemakaianMaterialBatch },
      penyesuaianStok: { findMany: async () => db.penyesuaianStok },
      batchProduksi: { findMany: async () => db.batchProduksi },
      produkKeluar: { findMany: async () => db.produkKeluar },
      logAktivitas: { findMany: async () => db.logAktivitas },
    } as unknown as PrismaService;
  }

  const service = new ReportsService(createMockPrisma(), new DemoStore());

  it('rekap-produksi menampilkan kedua varian urut berat dan mendukung filter produk varian sekunder', async () => {
    const all = await service.build('rekap-produksi', {});
    expect(all.baris).toHaveLength(1);
    expect(all.baris[0].produk).toBe(
      'Cookies jagung 250 g (8), Cookies jagung 500 g (2)',
    );
    expect(all.baris[0].diproduksi).toBe(10);
    expect(all.baris[0].material).toBe('Tepung jagung 3 kg');

    const only500 = await service.build('rekap-produksi', { produk: 'CKJ-500' });
    expect(only500.baris).toHaveLength(1);
    expect(only500.baris[0].produk).toBe('Cookies jagung 500 g');
    expect(only500.baris[0].diproduksi).toBe(2);
  });

  it('stok-expired memecah batch multi-varian menjadi baris per varian urut berat', async () => {
    const res = await service.build('stok-expired', {
      tanggal_acuan: '2026-11-20',
    });
    expect(res.baris).toHaveLength(2);
    expect(res.baris.map((r) => [r.kode_batch, r.produk, r.diproduksi, r.keluar, r.sisa])).toEqual([
      ['CKJ-261231-02', 'Cookies jagung 250 g', 8, 3, 5],
      ['CKJ-261231-02', 'Cookies jagung 500 g', 2, 1, 1],
    ]);

    const filtered = await service.build('stok-expired', {
      produk: 'CKJ-500',
      tanggal_acuan: '2026-11-20',
    });
    expect(filtered.baris).toHaveLength(1);
    expect(filtered.baris[0].produk).toBe('Cookies jagung 500 g');
  });

  it('produk-keluar menyertakan kolom varian dan memisahkan baris per varian', async () => {
    const res = await service.build('produk-keluar', {});
    expect(res.kolom.map((k) => k.key)).toEqual([
      'kode_batch',
      'varian',
      'tujuan',
      'transaksi',
      'jumlah',
    ]);
    expect(res.baris).toEqual([
      {
        kode_batch: 'CKJ-261231-02',
        varian: 'Cookies jagung 250 g',
        tujuan: 'penjualan',
        transaksi: 1,
        jumlah: 3,
      },
      {
        kode_batch: 'CKJ-261231-02',
        varian: 'Cookies jagung 500 g',
        tujuan: 'rusak',
        transaksi: 1,
        jumlah: 1,
      },
    ]);
  });

  it('kedaluwarsa-pemusnahan mencatat pemusnahan dan sisa kedaluwarsa per varian dalam satuan kemasan', async () => {
    const res = await service.build('kedaluwarsa-pemusnahan', {
      tanggal_acuan: '2026-12-05',
    });
    expect(res.baris).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kategori: 'Produk jadi',
          kode: 'CKJ-261231-02',
          nama: 'Cookies jagung 500 g',
          status: 'Dimusnahkan (Rusak)',
          jumlah: 1,
          satuan: 'kemasan',
        }),
        expect.objectContaining({
          kategori: 'Produk jadi',
          kode: 'CKJ-261231-02',
          nama: 'Cookies jagung 250 g',
          status: 'Belum dimusnahkan',
          jumlah: 5,
          satuan: 'kemasan',
        }),
        expect.objectContaining({
          kategori: 'Produk jadi',
          kode: 'CKJ-261231-02',
          nama: 'Cookies jagung 500 g',
          status: 'Belum dimusnahkan',
          jumlah: 1,
          satuan: 'kemasan',
        }),
      ]),
    );
  });

  it('jejak dan ketertelusuran menampilkan hasil_kemasan dan varian keluar serta bisa diekspor XLSX/PDF', async () => {
    const j = await service.jejak('CKJ-261231-02');
    expect(j.batch.produk).toBe(
      'Cookies jagung 250 g (8), Cookies jagung 500 g (2)',
    );
    expect(j.hasil_kemasan.map((h) => [h.nama_produk, h.jumlah_kemasan, h.jumlah_keluar, h.sisa_kemasan])).toEqual([
      ['Cookies jagung 250 g', 8, 3, 5],
      ['Cookies jagung 500 g', 2, 1, 1],
    ]);
    expect(j.keluar.map((k) => k.varian)).toEqual([
      'Cookies jagung 250 g',
      'Cookies jagung 500 g',
    ]);

    const r = await service.build('ketertelusuran', {
      kode_batch: 'CKJ-261231-02',
    });
    expect(r.baris.filter((b) => b.bagian === 'Hasil kemasan')).toHaveLength(2);
    expect(
      r.baris.some((b) => b.bagian === 'Produk keluar' && b.kode === 'penjualan (Cookies jagung 250 g)'),
    ).toBe(true);
    expect((await toXlsx(r)).subarray(0, 2).toString()).toBe('PK');
    expect((await toPdf(r)).subarray(0, 4).toString()).toBe('%PDF');
  });

  it('kartu-stok menyembunyikan master terhapus tanpa histori dan menolak rentang tanggal terbalik', async () => {
    const kartu = await service.build('kartu-stok', {});
    expect(kartu.baris.some((b) => b.kode === 'BHN-OLD')).toBe(false);
    await expect(
      service.build('kartu-stok', { from: '2026-12-10', to: '2026-12-01' }),
    ).rejects.toThrow('Tanggal awal tidak boleh melebihi tanggal akhir.');
  });
});
