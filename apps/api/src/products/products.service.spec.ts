import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsService } from './products.service';

describe('ProductsService', () => {
  let service: ProductsService;
  let prismaMock: {
    masterProduk: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    batchProduksi: { count: jest.Mock };
    hasilKemasanBatch: { count: jest.Mock };
    templateMaterialProduk: {
      deleteMany: jest.Mock;
      createMany: jest.Mock;
    };
    logAktivitas: { create: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prismaMock = {
      masterProduk: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      batchProduksi: { count: jest.fn() },
      hasilKemasanBatch: { count: jest.fn().mockResolvedValue(0) },
      templateMaterialProduk: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      logAktivitas: { create: jest.fn().mockResolvedValue({ id: 1 }) },
      $transaction: jest.fn(async (callback: (tx: typeof prismaMock) => unknown) =>
        callback(prismaMock),
      ),
    };
    service = new ProductsService(prismaMock as unknown as PrismaService);
  });

  it('lists all products ordered by kode_produk', async () => {
    prismaMock.masterProduk.findMany.mockResolvedValue([
      {
        kode_produk: 'CKJ-250',
        nama_produk: 'Cookies jagung 250 g',
        masa_simpan_hari: 30,
        _count: { batch: 3 },
      },
    ]);

    const result = await service.findAll();
    expect(result).toHaveLength(1);
    expect(result[0].kode_produk).toBe('CKJ-250');
  });

  it('throws NotFoundException when product is missing on findOne', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue(null);
    await expect(service.findOne('CKJ-999')).rejects.toThrow(NotFoundException);
  });

  it('rejects invalid create payload with BadRequestException', async () => {
    await expect(
      service.create({
        kode_produk: '',
        nama_produk: '',
        masa_simpan_hari: 0,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws ConflictException when kode_produk already exists', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-250',
      nama_produk: 'Cookies jagung 250 g',
      masa_simpan_hari: 30,
      deleted_at: null,
    });

    await expect(
      service.create({
        kode_produk: 'CKJ-250',
        nama_produk: 'Cookies jagung 250 g',
        masa_simpan_hari: 30,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('restores a soft-deleted product when re-created with the same kode_produk', async () => {
    const deletedAt = new Date('2026-12-20T00:00:00.000Z');
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-1000',
      nama_produk: 'Cookies jagung 1 kg lama',
      masa_simpan_hari: 30,
      deleted_at: deletedAt,
      deleted_by: 2,
    });
    prismaMock.masterProduk.update.mockResolvedValue({
      kode_produk: 'CKJ-1000',
      nama_produk: 'Cookies jagung 1 kg',
      masa_simpan_hari: 45,
      deleted_at: null,
      deleted_by: null,
      template_material: [
        { id: 5, jenis: 'bahan', kode_material: 'BHN-01', jumlah_per_pcs: '0.4' },
      ],
    });

    const restored = await service.create(
      {
        kode_produk: 'CKJ-1000',
        nama_produk: 'Cookies jagung 1 kg',
        masa_simpan_hari: 45,
        template_material: [
          { jenis: 'bahan', kode_material: 'BHN-01', jumlah_per_pcs: 0.4 },
        ],
      },
      1,
    );

    expect(prismaMock.templateMaterialProduk.deleteMany).toHaveBeenCalledWith({
      where: { kode_produk: 'CKJ-1000' },
    });
    expect(prismaMock.templateMaterialProduk.createMany).toHaveBeenCalledWith({
      data: [
        {
          kode_produk: 'CKJ-1000',
          jenis: 'bahan',
          kode_material: 'BHN-01',
          jumlah_per_pcs: 0.4,
        },
      ],
    });
    expect(prismaMock.masterProduk.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { kode_produk: 'CKJ-1000' },
        data: {
          nama_produk: 'Cookies jagung 1 kg',
          masa_simpan_hari: 45,
          deleted_at: null,
          deleted_by: null,
        },
      }),
    );
    expect(prismaMock.logAktivitas.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pengguna: 1,
          aksi: 'TAMBAH_MASTER_PRODUK',
        }),
      }),
    );
    expect(restored).toEqual({
      kode_produk: 'CKJ-1000',
      nama_produk: 'Cookies jagung 1 kg',
      masa_simpan_hari: 45,
      deleted_at: null,
      deleted_by: null,
      template_material: [
        { id: 5, jenis: 'bahan', kode_material: 'BHN-01', jumlah_per_pcs: 0.4 },
      ],
    });
  });

  it('creates a valid product with template_material', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue(null);
    prismaMock.masterProduk.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        kode_produk: data.kode_produk,
        nama_produk: data.nama_produk,
        masa_simpan_hari: data.masa_simpan_hari,
        template_material: [
          { id: 1, jenis: 'bahan', kode_material: 'BHN-01', jumlah_per_pcs: '0.2' },
        ],
      }),
    );

    const created = await service.create({
      kode_produk: 'CKJ-1000',
      nama_produk: 'Cookies jagung 1 kg',
      masa_simpan_hari: 45,
      template_material: [
        { jenis: 'bahan', kode_material: 'BHN-01', jumlah_per_pcs: 0.2 },
      ],
    });

    expect(created).toEqual({
      kode_produk: 'CKJ-1000',
      nama_produk: 'Cookies jagung 1 kg',
      masa_simpan_hari: 45,
      template_material: [
        { id: 1, jenis: 'bahan', kode_material: 'BHN-01', jumlah_per_pcs: 0.2 },
      ],
    });
  });

  it('rejects duplicate template material entries', async () => {
    await expect(
      service.create({
        kode_produk: 'CKJ-1000',
        nama_produk: 'Cookies jagung 1 kg',
        masa_simpan_hari: 45,
        template_material: [
          { jenis: 'bahan', kode_material: 'BHN-01', jumlah_per_pcs: 0.1 },
          { jenis: 'bahan', kode_material: 'BHN-01', jumlah_per_pcs: 0.2 },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('updates product template_material inside a transaction', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-500',
      nama_produk: 'Cookies jagung 500 g',
      masa_simpan_hari: 30,
      template_material: [],
    });
    prismaMock.masterProduk.update.mockResolvedValue({
      kode_produk: 'CKJ-500',
      nama_produk: 'Cookies jagung 500 g',
      masa_simpan_hari: 30,
      template_material: [
        { id: 10, jenis: 'kemasan', kode_material: 'KMS-02', jumlah_per_pcs: '1' },
      ],
    });

    const updated = await service.update(
      'CKJ-500',
      {
        template_material: [
          { jenis: 'kemasan', kode_material: 'KMS-02', jumlah_per_pcs: 1 },
        ],
      },
      1,
    );

    expect(prismaMock.templateMaterialProduk.deleteMany).toHaveBeenCalledWith({
      where: { kode_produk: 'CKJ-500' },
    });
    expect(prismaMock.templateMaterialProduk.createMany).toHaveBeenCalledTimes(1);
    expect(updated.template_material).toEqual([
      { id: 10, jenis: 'kemasan', kode_material: 'KMS-02', jumlah_per_pcs: 1 },
    ]);
  });

  it('updates an existing product', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-250',
      nama_produk: 'Cookies jagung 250 g',
      masa_simpan_hari: 30,
    });
    prismaMock.masterProduk.update.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        kode_produk: 'CKJ-250',
        nama_produk: 'Cookies jagung 250 g',
        masa_simpan_hari: 45,
        ...data,
      }),
    );

    const updated = await service.update('CKJ-250', { masa_simpan_hari: 45 }, 1);
    expect(updated.masa_simpan_hari).toBe(45);
    expect(prismaMock.logAktivitas.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pengguna: 1,
          aksi: 'UBAH_MASTER_PRODUK',
        }),
      }),
    );
  });

  it('rejects empty update payload with BadRequestException', async () => {
    await expect(service.update('CKJ-250', {})).rejects.toThrow(
      BadRequestException,
    );
  });

  it('blocks deleting products referenced by batches', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-250',
      deleted_at: null,
    });
    prismaMock.batchProduksi.count.mockResolvedValue(1);

    await expect(service.delete('CKJ-250')).rejects.toThrow(ConflictException);
    expect(prismaMock.masterProduk.update).not.toHaveBeenCalled();
    expect(prismaMock.masterProduk.delete).not.toHaveBeenCalled();
  });

  it('blocks deleting products referenced only by HasilKemasanBatch', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-500',
      deleted_at: null,
    });
    prismaMock.batchProduksi.count.mockResolvedValue(0);
    prismaMock.hasilKemasanBatch.count.mockResolvedValue(1);

    await expect(service.delete('CKJ-500')).rejects.toThrow(ConflictException);
    expect(prismaMock.masterProduk.update).not.toHaveBeenCalled();
  });

  it('soft deletes an unreferenced product and logs activity', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-1000',
      nama_produk: 'Cookies jagung 1 kg',
      masa_simpan_hari: 45,
      deleted_at: null,
    });
    prismaMock.batchProduksi.count.mockResolvedValue(0);
    prismaMock.masterProduk.update.mockResolvedValue({
      kode_produk: 'CKJ-1000',
    });

    await expect(service.delete('CKJ-1000', 1)).resolves.toEqual({
      kode_produk: 'CKJ-1000',
      deleted: true,
    });
    expect(prismaMock.masterProduk.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { kode_produk: 'CKJ-1000' },
        data: expect.objectContaining({
          deleted_by: 1,
          deleted_at: expect.any(Date),
        }),
      }),
    );
    expect(prismaMock.masterProduk.delete).not.toHaveBeenCalled();
    expect(prismaMock.logAktivitas.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pengguna: 1,
          aksi: 'HAPUS_MASTER_PRODUK',
        }),
      }),
    );
  });
});
