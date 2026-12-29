import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BatchesService } from './batches.service';

describe('BatchesService', () => {
  let service: BatchesService;
  let prismaMock: {
    batchProduksi: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      findUniqueOrThrow: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    masterProduk: {
      findUnique: jest.Mock;
    };
    bahanMasuk: {
      aggregate: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
    };
    kemasanMasuk: {
      aggregate: jest.Mock;
    };
    labelMasuk: {
      aggregate: jest.Mock;
    };
    perlengkapanMasuk: {
      aggregate: jest.Mock;
    };
    pemakaianMaterialBatch: {
      aggregate: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      findMany: jest.Mock;
    };
    produkKeluar: {
      count: jest.Mock;
    };
    penyesuaianStok: {
      aggregate: jest.Mock;
      findMany: jest.Mock;
    };
    logAktivitas: {
      create: jest.Mock;
      findMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prismaMock = {
      batchProduksi: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      masterProduk: {
        findUnique: jest.fn(),
      },
      bahanMasuk: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { jumlah: 100 } }),
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 1, kode_bahan: 'BHN-01' }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      kemasanMasuk: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { jumlah: 100 } }),
      },
      labelMasuk: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { jumlah: 100 } }),
      },
      perlengkapanMasuk: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { jumlah: 100 } }),
      },
      pemakaianMaterialBatch: {
        aggregate: jest.fn().mockResolvedValue({
          _sum: { jumlah_terpakai: 0, jumlah_rusak: 0 },
        }),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 99 }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      produkKeluar: {
        count: jest.fn().mockResolvedValue(0),
      },
      penyesuaianStok: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { selisih: 0 } }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      logAktivitas: {
        create: jest.fn().mockResolvedValue({ id: 1 }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn(async (cb: (tx: typeof prismaMock) => unknown) =>
        cb(prismaMock),
      ),
    };

    service = new BatchesService(prismaMock as unknown as PrismaService);
  });

  it('rejects invalid payload with BadRequestException', async () => {
    await expect(
      service.create({
        tanggal_produksi: 'bukan-tanggal',
        kode_produk: '',
        jumlah_diproduksi: -5,
        pelaksana: '',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws NotFoundException when produk does not exist', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue(null);

    await expect(
      service.create({
        tanggal_produksi: '2026-12-22',
        kode_produk: 'CKJ-999',
        jumlah_diproduksi: 50,
        pelaksana: 'KWT Dahlia Indah',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('throws ConflictException when kode_batch already exists', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-250',
      nama_produk: 'Cookies jagung 250 g',
      masa_simpan_hari: 30,
    });
    prismaMock.batchProduksi.findUnique.mockResolvedValue({
      kode_batch: 'CKJ-261222-01',
    });

    await expect(
      service.create({
        kode_batch: 'CKJ-261222-01',
        tanggal_produksi: '2026-12-22',
        kode_produk: 'CKJ-250',
        jumlah_diproduksi: 50,
        pelaksana: 'KWT Dahlia Indah',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('creates batch with auto-generated kode_batch and expired date', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-250',
      nama_produk: 'Cookies jagung 250 g',
      masa_simpan_hari: 30,
    });
    prismaMock.batchProduksi.findMany.mockResolvedValue([]);
    prismaMock.batchProduksi.findUnique.mockResolvedValue(null);
    prismaMock.batchProduksi.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        ...data,
        produk: {
          kode_produk: 'CKJ-250',
          nama_produk: 'Cookies jagung 250 g',
          masa_simpan_hari: 30,
        },
        material: [
          {
            id: 1,
            kode_batch: 'CKJ-261222-01',
            jenis: 'bahan',
            kode_material: 'BHN-01',
            id_bahan_masuk: 1,
            jumlah_terpakai: 5,
            jumlah_rusak: 0,
          },
        ],
        keluar: [],
      }),
    );

    const result = await service.create({
      tanggal_produksi: '2026-12-22',
      kode_produk: 'CKJ-250',
      jumlah_diproduksi: 80,
      jumlah_reject: 2,
      pelaksana: 'KWT Dahlia Indah',
      material: [
        {
          jenis: 'bahan',
          kode_material: 'BHN-01',
          id_bahan_masuk: 1,
          jumlah_terpakai: 5,
          jumlah_rusak: 0,
        },
      ],
    });

    expect(result.kode_batch).toBe('CKJ-261222-01');
    expect(result.tanggal_expired.toISOString().slice(0, 10)).toBe(
      '2027-01-21',
    );
    expect(result.total_keluar).toBe(0);
    expect(result.sisa_stok).toBe(80);
  });

  it('rejects production when material usage would make bahan stock negative', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-250',
      nama_produk: 'Cookies jagung 250 g',
      masa_simpan_hari: 30,
    });
    prismaMock.batchProduksi.findMany.mockResolvedValue([]);
    prismaMock.batchProduksi.findUnique.mockResolvedValue(null);
    prismaMock.bahanMasuk.aggregate.mockResolvedValue({
      _sum: { jumlah: 10 },
    });

    await expect(
      service.create({
        tanggal_produksi: '2026-12-22',
        kode_produk: 'CKJ-250',
        jumlah_diproduksi: 80,
        pelaksana: 'KWT Dahlia Indah',
        material: [
          {
            jenis: 'bahan',
            kode_material: 'BHN-01',
            jumlah_terpakai: 6,
          },
          {
            jenis: 'bahan',
            kode_material: 'BHN-01',
            jumlah_terpakai: 5,
          },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prismaMock.batchProduksi.create).not.toHaveBeenCalled();
  });

  it('rejects updateHasil when jumlah_diproduksi < total_keluar', async () => {
    prismaMock.batchProduksi.findUnique.mockResolvedValue({
      kode_batch: 'CKJ-261015-01',
      jumlah_diproduksi: 120,
      jumlah_reject: 0,
      tanggal_expired: new Date(Date.UTC(2026, 10, 14)),
      catatan: null,
      keluar: [{ jumlah: 95 }],
    });

    await expect(
      service.updateHasil('CKJ-261015-01', { jumlah_diproduksi: 50 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('checks total_keluar inside a serializable transaction on updateHasil', async () => {
    prismaMock.batchProduksi.findUnique.mockResolvedValue({
      kode_batch: 'CKJ-261015-01',
      jumlah_diproduksi: 100,
      jumlah_reject: 0,
      deleted_at: null,
      keluar: [{ jumlah: 80 }],
    });

    await expect(
      service.updateHasil('CKJ-261015-01', { jumlah_diproduksi: 79 }),
    ).rejects.toThrow(BadRequestException);
    expect(prismaMock.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    });
    expect(prismaMock.batchProduksi.update).not.toHaveBeenCalled();
  });

  it('computes total_keluar and sisa_stok in findAll', async () => {
    prismaMock.batchProduksi.findMany.mockResolvedValue([
      {
        kode_batch: 'CKJ-261015-01',
        tanggal_produksi: new Date(Date.UTC(2026, 9, 15)),
        kode_produk: 'CKJ-250',
        jumlah_diproduksi: 120,
        jumlah_reject: 0,
        tanggal_expired: new Date(Date.UTC(2026, 10, 14)),
        status: 'Expired',
        pelaksana: 'KWT Dahlia Indah',
        catatan: null,
        produk: {
          kode_produk: 'CKJ-250',
          nama_produk: 'Cookies jagung 250 g',
          masa_simpan_hari: 30,
        },
        keluar: [{ jumlah: 60 }, { jumlah: 35 }],
      },
    ]);

    const result = await service.findAll();
    expect(result).toHaveLength(1);
    expect(result[0].total_keluar).toBe(95);
    expect(result[0].sisa_stok).toBe(25);
    expect(result[0].status).toBe('Expired');
  });

  it('blocks deleting batches with material or outgoing history', async () => {
    prismaMock.batchProduksi.findUnique.mockResolvedValue({
      kode_batch: 'CKJ-261015-01',
      deleted_at: null,
    });
    prismaMock.pemakaianMaterialBatch.count.mockResolvedValue(1);

    await expect(service.delete('CKJ-261015-01')).rejects.toThrow(
      ConflictException,
    );
    expect(prismaMock.batchProduksi.update).not.toHaveBeenCalled();
    expect(prismaMock.batchProduksi.delete).not.toHaveBeenCalled();
  });

  it('soft deletes an unreferenced batch and records LogAktivitas', async () => {
    prismaMock.batchProduksi.findUnique.mockResolvedValue({
      kode_batch: 'CKJ-261015-01',
      kode_produk: 'CKJ-250',
      jumlah_diproduksi: 120,
      jumlah_reject: 0,
      pelaksana: 'KWT Dahlia Indah',
      deleted_at: null,
    });
    prismaMock.batchProduksi.update.mockResolvedValue({
      kode_batch: 'CKJ-261015-01',
    });

    await expect(service.delete('CKJ-261015-01', 1)).resolves.toEqual({
      kode_batch: 'CKJ-261015-01',
      deleted: true,
    });
    expect(prismaMock.batchProduksi.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { kode_batch: 'CKJ-261015-01' },
        data: expect.objectContaining({
          deleted_by: 1,
          deleted_at: expect.any(Date),
        }),
      }),
    );
    expect(prismaMock.batchProduksi.delete).not.toHaveBeenCalled();
    expect(prismaMock.logAktivitas.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pengguna: 1,
          aksi: 'HAPUS_BATCH',
        }),
      }),
    );
  });

  it('adds missing material usage to an existing batch and logs TAMBAH_MATERIAL_BATCH', async () => {
    prismaMock.batchProduksi.findUnique.mockResolvedValue({
      kode_batch: 'CKJ-261120-01',
      deleted_at: null,
    });
    prismaMock.labelMasuk.aggregate.mockResolvedValue({ _sum: { jumlah: 300 } });
    prismaMock.batchProduksi.findUniqueOrThrow.mockResolvedValue({
      kode_batch: 'CKJ-261120-01',
      tanggal_produksi: new Date(Date.UTC(2026, 10, 20)),
      kode_produk: 'CKJ-500',
      jumlah_diproduksi: 45,
      jumlah_reject: 0,
      tanggal_expired: new Date(Date.UTC(2026, 11, 20)),
      status: 'Habis',
      pelaksana: 'KWT Dahlia Indah',
      catatan: null,
      produk: {
        kode_produk: 'CKJ-500',
        nama_produk: 'Cookies jagung 500 g',
        masa_simpan_hari: 30,
      },
      material: [
        {
          id: 99,
          kode_batch: 'CKJ-261120-01',
          jenis: 'label',
          kode_material: 'LBL-01',
          id_bahan_masuk: null,
          jumlah_terpakai: 45,
          jumlah_rusak: 0,
        },
      ],
      keluar: [{ jumlah: 45 }],
    });

    const result = await service.addMaterial(
      'CKJ-261120-01',
      { jenis: 'label', kode_material: 'LBL-01', jumlah_terpakai: 45, jumlah_rusak: 0 },
      1,
    );

    expect(prismaMock.pemakaianMaterialBatch.create).toHaveBeenCalled();
    expect(prismaMock.logAktivitas.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pengguna: 1,
          aksi: 'TAMBAH_MATERIAL_BATCH',
        }),
      }),
    );
    expect(result.material).toHaveLength(1);
  });

  it('rejects using an expired raw material lot (id_bahan_masuk)', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-250',
      nama_produk: 'Cookies jagung 250 g',
      masa_simpan_hari: 30,
      deleted_at: null,
    });
    prismaMock.batchProduksi.findMany.mockResolvedValue([]);
    prismaMock.batchProduksi.findUnique.mockResolvedValue(null);
    prismaMock.bahanMasuk.findFirst.mockResolvedValue({
      id: 7,
      kode_bahan: 'BHN-04',
      no_lot: 'LOT-EXP',
      tgl_kedaluwarsa: new Date(Date.UTC(2020, 0, 1)),
    });

    await expect(
      service.create({
        tanggal_produksi: '2026-12-29',
        kode_produk: 'CKJ-250',
        jumlah_diproduksi: 10,
        pelaksana: 'Operator',
        material: [
          {
            jenis: 'bahan',
            kode_material: 'BHN-04',
            id_bahan_masuk: 7,
            jumlah_terpakai: 2,
            jumlah_rusak: 0,
          },
        ],
      }),
    ).rejects.toThrow('sudah kedaluwarsa');
  });

  it('rejects creating a batch when all stock of a raw material is expired', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-250',
      nama_produk: 'Cookies jagung 250 g',
      masa_simpan_hari: 30,
      deleted_at: null,
    });
    prismaMock.batchProduksi.findMany.mockResolvedValue([]);
    prismaMock.batchProduksi.findUnique.mockResolvedValue(null);
    prismaMock.bahanMasuk.aggregate.mockResolvedValue({ _sum: { jumlah: 10 } });
    prismaMock.bahanMasuk.findMany.mockResolvedValue([
      {
        id: 1,
        kode_bahan: 'BHN-04',
        tanggal: new Date(Date.UTC(2020, 0, 1)),
        tgl_kedaluwarsa: new Date(Date.UTC(2020, 0, 10)),
        jumlah: 10,
      },
    ]);

    await expect(
      service.create({
        tanggal_produksi: '2026-12-29',
        kode_produk: 'CKJ-250',
        jumlah_diproduksi: 10,
        pelaksana: 'Operator',
        material: [
          {
            jenis: 'bahan',
            kode_material: 'BHN-04',
            jumlah_terpakai: 2,
            jumlah_rusak: 0,
          },
        ],
      }),
    ).rejects.toThrow('tidak memiliki stok layak pakai');
  });

  it('enforces usable (non-expired) stock limit when mixed with expired lot', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-250',
      nama_produk: 'Cookies jagung 250 g',
      masa_simpan_hari: 30,
      deleted_at: null,
    });
    prismaMock.batchProduksi.findMany.mockResolvedValue([]);
    prismaMock.batchProduksi.findUnique.mockResolvedValue(null);
    prismaMock.bahanMasuk.aggregate.mockResolvedValue({ _sum: { jumlah: 15 } });
    prismaMock.bahanMasuk.findMany.mockResolvedValue([
      {
        id: 1,
        kode_bahan: 'BHN-04',
        tanggal: new Date(Date.UTC(2020, 0, 1)),
        tgl_kedaluwarsa: new Date(Date.UTC(2020, 0, 10)),
        jumlah: 10,
      },
      {
        id: 2,
        kode_bahan: 'BHN-04',
        tanggal: new Date(Date.UTC(2026, 11, 20)),
        tgl_kedaluwarsa: new Date(Date.UTC(2030, 0, 10)),
        jumlah: 5,
      },
    ]);

    await expect(
      service.create({
        tanggal_produksi: '2026-12-29',
        kode_produk: 'CKJ-250',
        jumlah_diproduksi: 10,
        pelaksana: 'Operator',
        material: [
          {
            jenis: 'bahan',
            kode_material: 'BHN-04',
            jumlah_terpakai: 6,
            jumlah_rusak: 0,
          },
        ],
      }),
    ).rejects.toThrow('layak pakai 5');

    prismaMock.batchProduksi.create.mockResolvedValue({
      kode_batch: 'CKJ-261229-01',
      tanggal_produksi: new Date(Date.UTC(2026, 11, 29)),
      kode_produk: 'CKJ-250',
      jumlah_diproduksi: 10,
      jumlah_reject: 0,
      tanggal_expired: new Date(Date.UTC(2027, 0, 28)),
      status: 'Aman',
      pelaksana: 'Operator',
      catatan: null,
      produk: {
        kode_produk: 'CKJ-250',
        nama_produk: 'Cookies jagung 250 g',
        masa_simpan_hari: 30,
      },
      material: [],
      keluar: [],
    });

    await expect(
      service.create({
        tanggal_produksi: '2026-12-29',
        kode_produk: 'CKJ-250',
        jumlah_diproduksi: 10,
        pelaksana: 'Operator',
        material: [
          {
            jenis: 'bahan',
            kode_material: 'BHN-04',
            jumlah_terpakai: 5,
            jumlah_rusak: 0,
          },
        ],
      }),
    ).resolves.toMatchObject({ kode_batch: 'CKJ-261229-01' });
  });
});

describe('BatchesService.previewKodeBatch', () => {
  const buat = (kode: string[]) => {
    const findMany = jest.fn().mockResolvedValue(kode.map((kode_batch) => ({ kode_batch })));
    return new BatchesService({ batchProduksi: { findMany } } as unknown as PrismaService);
  };

  it('melanjutkan dari nomor terbesar, termasuk setelah 99', async () => {
    const service = buat(['CKJ-261228-99', 'CKJ-261228-100']);
    await expect(service.previewKodeBatch('2026-12-28')).resolves.toEqual({
      kode_batch: 'CKJ-261228-101',
    });
  });

  it('menolak tanggal yang tidak valid', async () => {
    await expect(buat([]).previewKodeBatch('2026-02-31')).rejects.toThrow('YYYY-MM-DD');
  });
});
