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
    });

    await expect(
      service.create({
        kode_produk: 'CKJ-250',
        nama_produk: 'Cookies jagung 250 g',
        masa_simpan_hari: 30,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('creates a valid product', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue(null);
    prismaMock.masterProduk.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => data,
    );

    const created = await service.create({
      kode_produk: 'CKJ-1000',
      nama_produk: 'Cookies jagung 1 kg',
      masa_simpan_hari: 45,
    });

    expect(created).toEqual({
      kode_produk: 'CKJ-1000',
      nama_produk: 'Cookies jagung 1 kg',
      masa_simpan_hari: 45,
    });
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

    const updated = await service.update('CKJ-250', { masa_simpan_hari: 45 });
    expect(updated.masa_simpan_hari).toBe(45);
  });

  it('rejects empty update payload with BadRequestException', async () => {
    await expect(service.update('CKJ-250', {})).rejects.toThrow(
      BadRequestException,
    );
  });

  it('blocks deleting products referenced by batches', async () => {
    prismaMock.masterProduk.findUnique.mockResolvedValue({
      kode_produk: 'CKJ-250',
    });
    prismaMock.batchProduksi.count.mockResolvedValue(1);

    await expect(service.delete('CKJ-250')).rejects.toThrow(ConflictException);
    expect(prismaMock.masterProduk.delete).not.toHaveBeenCalled();
  });
});
