import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CreateProductInput, createProductSchema } from '@cookies/shared';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';

export const updateProductSchema = createProductSchema
  .omit({ kode_produk: true })
  .partial();

export type UpdateProductInput = z.infer<typeof updateProductSchema>;

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Daftar seluruh varian MasterProduk beserta jumlah batch terkait.
   */
  async findAll() {
    return this.prisma.masterProduk.findMany({
      include: {
        _count: {
          select: { batch: true },
        },
      },
      orderBy: { kode_produk: 'asc' },
    });
  }

  /**
   * Detail satu MasterProduk berdasarkan kode_produk.
   */
  async findOne(kodeProduk: string) {
    const product = await this.prisma.masterProduk.findUnique({
      where: { kode_produk: kodeProduk },
      include: {
        _count: {
          select: { batch: true },
        },
      },
    });

    if (!product) {
      throw new NotFoundException(`Produk ${kodeProduk} tidak ditemukan`);
    }

    return product;
  }

  /**
   * Tambah varian MasterProduk baru (validasi createProductSchema dari @cookies/shared).
   */
  async create(rawBody: unknown) {
    const parsed = createProductSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validasi produk gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const input: CreateProductInput = parsed.data;
    const existing = await this.prisma.masterProduk.findUnique({
      where: { kode_produk: input.kode_produk },
    });
    if (existing) {
      throw new ConflictException(
        `Kode produk ${input.kode_produk} sudah terdaftar`,
      );
    }

    return this.prisma.masterProduk.create({
      data: {
        kode_produk: input.kode_produk,
        nama_produk: input.nama_produk,
        masa_simpan_hari: input.masa_simpan_hari,
      },
    });
  }

  /**
   * Ubah nama_produk dan/atau masa_simpan_hari pada MasterProduk.
   */
  async update(kodeProduk: string, rawBody: unknown) {
    const parsed = updateProductSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validasi pembaruan produk gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const input: UpdateProductInput = parsed.data;
    if (
      input.nama_produk === undefined &&
      input.masa_simpan_hari === undefined
    ) {
      throw new BadRequestException(
        'Minimal satu field (nama_produk atau masa_simpan_hari) harus diisi',
      );
    }

    const existing = await this.prisma.masterProduk.findUnique({
      where: { kode_produk: kodeProduk },
    });
    if (!existing) {
      throw new NotFoundException(`Produk ${kodeProduk} tidak ditemukan`);
    }

    return this.prisma.masterProduk.update({
      where: { kode_produk: kodeProduk },
      data: {
        ...(input.nama_produk !== undefined
          ? { nama_produk: input.nama_produk }
          : {}),
        ...(input.masa_simpan_hari !== undefined
          ? { masa_simpan_hari: input.masa_simpan_hari }
          : {}),
      },
    });
  }

  async delete(kodeProduk: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const product = await tx.masterProduk.findUnique({
          where: { kode_produk: kodeProduk },
        });
        if (!product) {
          throw new NotFoundException(`Produk ${kodeProduk} tidak ditemukan`);
        }
        const batchCount = await tx.batchProduksi.count({
          where: { kode_produk: kodeProduk },
        });
        if (batchCount > 0) {
          throw new ConflictException(
            `Produk ${kodeProduk} tidak dapat dihapus karena masih digunakan oleh ${batchCount} batch produksi.`,
          );
        }

        await tx.masterProduk.delete({
          where: { kode_produk: kodeProduk },
        });
        return { kode_produk: kodeProduk, deleted: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
}
