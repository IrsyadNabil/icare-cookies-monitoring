import { ConflictException } from '@nestjs/common';
import type { AuthUser } from '@cookies/shared';
import { PrismaService } from '../prisma/prisma.service';
import { KemasanLabelService } from './kemasan-label.service';

describe('KemasanLabelService deletions', () => {
  const user: AuthUser = {
    id: 1,
    nama: 'Admin',
    username: 'admin',
    peran: 'ADMIN',
    status_aktif: true,
  };
  let service: KemasanLabelService;
  let tx: Record<string, Record<string, jest.Mock>>;

  beforeEach(() => {
    tx = {
      masterKemasan: { findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
      masterLabel: { findUnique: jest.fn(), delete: jest.fn() },
      kemasanMasuk: {
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn(),
        aggregate: jest.fn().mockResolvedValue({ _sum: { jumlah: 0 } }),
        delete: jest.fn(),
      },
      labelMasuk: {
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn(),
        aggregate: jest.fn().mockResolvedValue({ _sum: { jumlah: 0 } }),
        delete: jest.fn(),
      },
      pemakaianMaterialBatch: {
        count: jest.fn().mockResolvedValue(0),
        aggregate: jest.fn().mockResolvedValue({
          _sum: { jumlah_terpakai: 0, jumlah_rusak: 0 },
        }),
      },
      penyesuaianStok: {
        count: jest.fn().mockResolvedValue(0),
        findFirst: jest.fn(),
        aggregate: jest.fn().mockResolvedValue({ _sum: { selisih: 0 } }),
        delete: jest.fn(),
      },
      logAktivitas: { create: jest.fn() },
    };
    const prisma = {
      masterKemasan: tx.masterKemasan,
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) =>
        callback(tx),
      ),
    } as unknown as PrismaService;
    service = new KemasanLabelService(prisma);
  });

  it('soft deletes a master so its history is kept', async () => {
    tx.masterKemasan.findUnique.mockResolvedValue({
      kode_kemasan: 'KMS-01',
      nama_ukuran: 'Pouch',
      deleted_at: null,
    });

    await service.deleteMaster('kemasan', 'KMS-01', user);

    expect(tx.masterKemasan.update).toHaveBeenCalled();
    expect(tx.masterKemasan.delete).not.toHaveBeenCalled();
  });

  it('blocks deleting a receipt when the stock balance would become negative', async () => {
    tx.kemasanMasuk.findUnique.mockResolvedValue({
      id: 5,
      kode_kemasan: 'KMS-01',
      jumlah: 10,
    });
    tx.kemasanMasuk.aggregate.mockResolvedValue({ _sum: { jumlah: 10 } });
    tx.pemakaianMaterialBatch.aggregate.mockResolvedValue({
      _sum: { jumlah_terpakai: 8, jumlah_rusak: 1 },
    });

    await expect(
      service.deleteReceipt('ADMIN', 'kemasan', 5, user),
    ).rejects.toThrow(ConflictException);
    expect(tx.kemasanMasuk.delete).not.toHaveBeenCalled();
  });
});