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
      create: jest.Mock;
      update: jest.Mock;
    };
    masterProduk: {
      findUnique: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prismaMock = {
      batchProduksi: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      masterProduk: {
        findUnique: jest.fn(),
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
            kode_material: 'TPG-01',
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
          kode_material: 'TPG-01',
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
});
