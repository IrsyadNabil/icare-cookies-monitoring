import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  CreateProductInput,
  createProductSchema,
  TemplateMaterialItemInput,
} from '@cookies/shared';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';

export const updateProductSchema = createProductSchema
  .omit({ kode_produk: true })
  .partial();

export type UpdateProductInput = z.infer<typeof updateProductSchema>;

function serializeTemplate(
  rows?: Array<{
    id?: number;
    jenis: string;
    kode_material: string;
    jumlah_per_pcs: Prisma.Decimal | number | string;
  }>,
) {
  return (rows ?? []).map((row) => ({
    ...(row.id !== undefined ? { id: row.id } : {}),
    jenis: row.jenis,
    kode_material: row.kode_material,
    jumlah_per_pcs: Number(row.jumlah_per_pcs),
  }));
}

function assertUniqueTemplateMaterials(items: TemplateMaterialItemInput[]) {
  const seen = new Set<string>();
  for (const item of items) {
    const key = `${item.jenis}:${item.kode_material}`;
    if (seen.has(key)) {
      throw new BadRequestException(
        `Material ${item.kode_material} (${item.jenis}) tidak boleh duplikat di dalam template.`,
      );
    }
    seen.add(key);
  }
}

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Daftar seluruh varian MasterProduk beserta jumlah batch terkait dan template material.
   */
  async findAll() {
    const products = await this.prisma.masterProduk.findMany({
      where: { deleted_at: null },
      include: {
        _count: {
          select: { batch: { where: { deleted_at: null } } },
        },
        template_material: {
          orderBy: { id: 'asc' },
        },
      },
      orderBy: { kode_produk: 'asc' },
    });

    return products.map((product) => ({
      ...product,
      template_material: serializeTemplate(product.template_material),
    }));
  }

  /**
   * Detail satu MasterProduk berdasarkan kode_produk.
   */
  async findOne(kodeProduk: string) {
    const product = await this.prisma.masterProduk.findUnique({
      where: { kode_produk: kodeProduk },
      include: {
        _count: {
          select: { batch: { where: { deleted_at: null } } },
        },
        template_material: {
          orderBy: { id: 'asc' },
        },
      },
    });

    if (!product || product.deleted_at) {
      throw new NotFoundException(`Produk ${kodeProduk} tidak ditemukan`);
    }

    return {
      ...product,
      template_material: serializeTemplate(product.template_material),
    };
  }

  /**
   * Tambah varian MasterProduk baru (validasi createProductSchema dari @cookies/shared).
   * Jika kode_produk pernah di-soft-delete, pulihkan barisnya dengan data & template baru.
   */
  async create(rawBody: unknown, userId = 1) {
    const parsed = createProductSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validasi produk gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const input: CreateProductInput = parsed.data;
    const templateItems = input.template_material ?? [];
    assertUniqueTemplateMaterials(templateItems);

    const existing = await this.prisma.masterProduk.findUnique({
      where: { kode_produk: input.kode_produk },
    });
    if (existing) {
      if (!existing.deleted_at) {
        throw new ConflictException(
          `Kode produk ${input.kode_produk} sudah terdaftar`,
        );
      }

      const previousDeletedAt = existing.deleted_at;

      return this.prisma.$transaction(async (tx) => {
        await tx.templateMaterialProduk.deleteMany({
          where: { kode_produk: input.kode_produk },
        });
        if (templateItems.length > 0) {
          await tx.templateMaterialProduk.createMany({
            data: templateItems.map((item) => ({
              kode_produk: input.kode_produk,
              jenis: item.jenis,
              kode_material: item.kode_material,
              jumlah_per_pcs: item.jumlah_per_pcs,
            })),
          });
        }

        const restored = await tx.masterProduk.update({
          where: { kode_produk: input.kode_produk },
          data: {
            nama_produk: input.nama_produk,
            masa_simpan_hari: input.masa_simpan_hari,
            deleted_at: null,
            deleted_by: null,
          },
          include: {
            template_material: {
              orderBy: { id: 'asc' },
            },
          },
        });

        const newTemplates = serializeTemplate(restored.template_material);

        await tx.logAktivitas.create({
          data: {
            pengguna: userId,
            aksi: 'TAMBAH_MASTER_PRODUK',
            data_lama: {
              kode_produk: existing.kode_produk,
              nama_produk: existing.nama_produk,
              masa_simpan_hari: existing.masa_simpan_hari,
              deleted_at: previousDeletedAt.toISOString(),
              deleted_by: existing.deleted_by,
            },
            data_baru: {
              kode_produk: restored.kode_produk,
              nama_produk: restored.nama_produk,
              masa_simpan_hari: restored.masa_simpan_hari,
              template_material: newTemplates,
              deleted_at: null,
              deleted_by: null,
            },
          },
        });

        return {
          ...restored,
          template_material: newTemplates,
        };
      });
    }

    const created = await this.prisma.masterProduk.create({
      data: {
        kode_produk: input.kode_produk,
        nama_produk: input.nama_produk,
        masa_simpan_hari: input.masa_simpan_hari,
        ...(templateItems.length > 0
          ? {
              template_material: {
                create: templateItems.map((item) => ({
                  jenis: item.jenis,
                  kode_material: item.kode_material,
                  jumlah_per_pcs: item.jumlah_per_pcs,
                })),
              },
            }
          : {}),
      },
      include: {
        template_material: {
          orderBy: { id: 'asc' },
        },
      },
    });

    return {
      ...created,
      template_material: serializeTemplate(created.template_material),
    };
  }

  /**
   * Ubah nama_produk, masa_simpan_hari, dan/atau template_material pada MasterProduk.
   */
  async update(kodeProduk: string, rawBody: unknown, userId = 1) {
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
      input.masa_simpan_hari === undefined &&
      input.template_material === undefined
    ) {
      throw new BadRequestException(
        'Minimal satu field (nama_produk, masa_simpan_hari, atau template_material) harus diisi',
      );
    }

    if (input.template_material !== undefined) {
      assertUniqueTemplateMaterials(input.template_material);
    }

    const existing = await this.prisma.masterProduk.findUnique({
      where: { kode_produk: kodeProduk },
      include: {
        template_material: {
          orderBy: { id: 'asc' },
        },
      },
    });
    if (!existing || existing.deleted_at) {
      throw new NotFoundException(`Produk ${kodeProduk} tidak ditemukan`);
    }

    return this.prisma.$transaction(async (tx) => {
      if (input.template_material !== undefined) {
        await tx.templateMaterialProduk.deleteMany({
          where: { kode_produk: kodeProduk },
        });
        if (input.template_material.length > 0) {
          await tx.templateMaterialProduk.createMany({
            data: input.template_material.map((item) => ({
              kode_produk: kodeProduk,
              jenis: item.jenis,
              kode_material: item.kode_material,
              jumlah_per_pcs: item.jumlah_per_pcs,
            })),
          });
        }
      }

      const updated = await tx.masterProduk.update({
        where: { kode_produk: kodeProduk },
        data: {
          ...(input.nama_produk !== undefined
            ? { nama_produk: input.nama_produk }
            : {}),
          ...(input.masa_simpan_hari !== undefined
            ? { masa_simpan_hari: input.masa_simpan_hari }
            : {}),
        },
        include: {
          template_material: {
            orderBy: { id: 'asc' },
          },
        },
      });

      const oldTemplates = serializeTemplate(existing.template_material);
      const newTemplates = serializeTemplate(updated.template_material);

      await tx.logAktivitas.create({
        data: {
          pengguna: userId,
          aksi: 'UBAH_MASTER_PRODUK',
          data_lama: {
            kode_produk: existing.kode_produk,
            nama_produk: existing.nama_produk,
            masa_simpan_hari: existing.masa_simpan_hari,
            template_material: oldTemplates,
          },
          data_baru: {
            kode_produk: updated.kode_produk,
            nama_produk: updated.nama_produk,
            masa_simpan_hari: updated.masa_simpan_hari,
            template_material: newTemplates,
          },
        },
      });

      return {
        ...updated,
        template_material: newTemplates,
      };
    });
  }

  async delete(kodeProduk: string, userId = 1) {
    return this.prisma.$transaction(
      async (tx) => {
        const product = await tx.masterProduk.findUnique({
          where: { kode_produk: kodeProduk },
        });
        if (!product || product.deleted_at) {
          throw new NotFoundException(`Produk ${kodeProduk} tidak ditemukan`);
        }
        const [batchCount, hasilKemasanCount] = await Promise.all([
          tx.batchProduksi.count({
            where: { kode_produk: kodeProduk, deleted_at: null },
          }),
          tx.hasilKemasanBatch.count({
            where: {
              kode_produk: kodeProduk,
              deleted_at: null,
              batch: { deleted_at: null },
            },
          }),
        ]);
        const totalRefs = batchCount + hasilKemasanCount;
        if (totalRefs > 0) {
          throw new ConflictException(
            `Produk ${kodeProduk} tidak dapat dihapus karena masih digunakan oleh ${totalRefs} catatan batch produksi.`,
          );
        }

        const deletedAt = new Date();
        await tx.masterProduk.update({
          where: { kode_produk: kodeProduk },
          data: { deleted_at: deletedAt, deleted_by: userId },
        });
        await tx.logAktivitas.create({
          data: {
            pengguna: userId,
            aksi: 'HAPUS_MASTER_PRODUK',
            data_lama: {
              kode_produk: product.kode_produk,
              nama_produk: product.nama_produk,
              masa_simpan_hari: product.masa_simpan_hari,
            },
            data_baru: {
              kode_produk: product.kode_produk,
              nama_produk: product.nama_produk,
              deleted_at: deletedAt.toISOString(),
              deleted_by: userId,
            },
          },
        });
        return { kode_produk: kodeProduk, deleted: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
}
