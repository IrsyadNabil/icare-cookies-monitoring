import { ConflictException, NotFoundException } from '@nestjs/common';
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
        update: jest.fn(),
        delete: jest.fn(),
      },
      labelMasuk: {
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn(),
        aggregate: jest.fn().mockResolvedValue({ _sum: { jumlah: 0 } }),
        update: jest.fn(),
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
        update: jest.fn(),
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
    expect(tx.kemasanMasuk.update).not.toHaveBeenCalled();
    expect(tx.kemasanMasuk.delete).not.toHaveBeenCalled();
  });

  it('soft deletes a receipt and logs activity when stock remains non-negative', async () => {
    tx.kemasanMasuk.findUnique.mockResolvedValue({
      id: 6,
      kode_kemasan: 'KMS-01',
      jumlah: 10,
      deleted_at: null,
    });
    tx.kemasanMasuk.aggregate.mockResolvedValue({ _sum: { jumlah: 50 } });
    tx.pemakaianMaterialBatch.aggregate.mockResolvedValue({
      _sum: { jumlah_terpakai: 10, jumlah_rusak: 0 },
    });

    await expect(
      service.deleteReceipt('ADMIN', 'kemasan', 6, user),
    ).resolves.toEqual({ id: 6, deleted: true });
    expect(tx.kemasanMasuk.update).toHaveBeenCalled();
    expect(tx.kemasanMasuk.delete).not.toHaveBeenCalled();
    expect(tx.logAktivitas.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          aksi: 'HAPUS_STOK_MASUK_KEMASAN',
        }),
      }),
    );
    expect(tx.kemasanMasuk.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { kode_kemasan: 'KMS-01', deleted_at: null },
      }),
    );
    expect(tx.pemakaianMaterialBatch.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          jenis: 'kemasan',
          kode_material: 'KMS-01',
          deleted_at: null,
        },
      }),
    );
    expect(tx.penyesuaianStok.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          jenis_item: 'kemasan',
          kode_item: 'KMS-01',
          deleted_at: null,
        },
      }),
    );
  });

  it('rejects deleting an already soft-deleted receipt with NotFoundException', async () => {
    tx.kemasanMasuk.findUnique.mockResolvedValue({
      id: 7,
      kode_kemasan: 'KMS-01',
      jumlah: 10,
      deleted_at: new Date('2026-12-20T00:00:00.000Z'),
    });

    await expect(
      service.deleteReceipt('ADMIN', 'kemasan', 7, user),
    ).rejects.toThrow(NotFoundException);
    expect(tx.kemasanMasuk.update).not.toHaveBeenCalled();
  });

  it('filters deleted_at: null when finding and aggregating in deleteAdjustment', async () => {
    tx.penyesuaianStok.findFirst.mockResolvedValue(null);

    await expect(
      service.deleteAdjustment('ADMIN', 'kemasan', 9, user),
    ).rejects.toThrow(NotFoundException);
    expect(tx.penyesuaianStok.findFirst).toHaveBeenCalledWith({
      where: { id: 9, jenis_item: 'kemasan', deleted_at: null },
    });

    tx.penyesuaianStok.findFirst.mockResolvedValue({
      id: 10,
      kode_item: 'KMS-01',
      selisih: 5,
      alasan: 'Uji',
      deleted_at: null,
    });
    tx.kemasanMasuk.aggregate.mockResolvedValue({ _sum: { jumlah: 20 } });
    tx.penyesuaianStok.aggregate.mockResolvedValue({ _sum: { selisih: 5 } });

    await expect(
      service.deleteAdjustment('ADMIN', 'kemasan', 10, user),
    ).resolves.toEqual({ id: 10, deleted: true });
    expect(tx.kemasanMasuk.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { kode_kemasan: 'KMS-01', deleted_at: null },
      }),
    );
    expect(tx.pemakaianMaterialBatch.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          jenis: 'kemasan',
          kode_material: 'KMS-01',
          deleted_at: null,
        },
      }),
    );
    expect(tx.penyesuaianStok.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          jenis_item: 'kemasan',
          kode_item: 'KMS-01',
          deleted_at: null,
        },
      }),
    );
  });

  it('ignores soft-deleted rows when checking a receipt deletion', async () => {
    tx.kemasanMasuk.findUnique.mockResolvedValue({ id: 5, kode_kemasan: 'KMS-01', jumlah: 10 });
    tx.kemasanMasuk.aggregate.mockResolvedValue({ _sum: { jumlah: 100 } });

    await service.deleteReceipt('ADMIN', 'kemasan', 5, user).catch(() => {});

    expect(tx.kemasanMasuk.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({ where: { kode_kemasan: 'KMS-01', deleted_at: null } }),
    );
  });

  it('refuses to delete a receipt twice', async () => {
    tx.kemasanMasuk.findUnique.mockResolvedValue({ id: 5, deleted_at: new Date() });

    await expect(service.deleteReceipt('ADMIN', 'kemasan', 5, user)).rejects.toThrow(
      'tidak ditemukan',
    );
  });

  it('logs a master deletion with the name the history looks for', async () => {
    tx.masterKemasan.findUnique.mockResolvedValue({ kode_kemasan: 'KMS-01', nama_ukuran: 'Pouch' });

    await service.deleteMaster('kemasan', 'KMS-01', user);

    expect(tx.logAktivitas.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ aksi: 'HAPUS_MASTER_KEMASAN' }),
      }),
    );
  });

  it('hides depleted (Habis) batches in getReconciliation even when label differs', async () => {
    const prisma = {
      batchProduksi: {
        findMany: jest.fn().mockResolvedValue([
          {
            kode_batch: 'CKJ-261120-01',
            tanggal_produksi: new Date('2026-11-20T00:00:00.000Z'),
            jumlah_diproduksi: 45,
            produk: { nama_produk: 'Cookies jagung 500 g' },
            keluar: [{ jumlah: 45 }],
            material: [
              { jenis: 'kemasan', kode_material: 'KMS-02', jumlah_terpakai: 45 },
              { jenis: 'label', kode_material: 'LBL-01', jumlah_terpakai: 0 },
            ],
          },
          {
            kode_batch: 'CKJ-261201-01',
            tanggal_produksi: new Date('2026-12-01T00:00:00.000Z'),
            jumlah_diproduksi: 20,
            produk: { nama_produk: 'Cookies jagung 250 g' },
            keluar: [{ jumlah: 5 }],
            material: [
              { jenis: 'kemasan', kode_material: 'KMS-01', jumlah_terpakai: 20 },
              { jenis: 'label', kode_material: 'LBL-01', jumlah_terpakai: 18 },
            ],
          },
        ]),
      },
    } as unknown as PrismaService;
    const svc = new KemasanLabelService(prisma);
    const rows = await svc.getReconciliation();
    expect(rows.map((r) => r.kode_batch)).toEqual(['CKJ-261201-01']);
  });
});