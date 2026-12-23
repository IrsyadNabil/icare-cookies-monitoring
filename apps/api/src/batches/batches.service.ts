import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CreateBatchInput, createBatchSchema } from '@cookies/shared';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import {
  calculateBatchStatus,
  calculateExpiredDate,
  calculateRemainingDays,
  DEFAULT_BATAS_PERINGATAN_HARI,
  formatKodeBatch,
  getKodeBatchPrefix,
  toUtcDateOnly,
} from './batches.utils';

export const updateBatchResultSchema = z.object({
  jumlah_diproduksi: z.coerce
    .number()
    .int('Jumlah diproduksi harus bilangan bulat')
    .positive('Jumlah diproduksi harus lebih dari 0')
    .optional(),
  jumlah_reject: z.coerce
    .number()
    .int('Jumlah reject harus bilangan bulat')
    .nonnegative('Jumlah reject tidak boleh negatif')
    .optional(),
  catatan: z
    .string()
    .trim()
    .max(500, 'Catatan maksimal 500 karakter')
    .optional()
    .nullable(),
});

export type UpdateBatchResultInput = z.infer<typeof updateBatchResultSchema>;

interface ListBatchesQuery {
  status?: string;
  kode_produk?: string;
  batas_hari?: number;
}

@Injectable()
export class BatchesService {
  constructor(private readonly prisma: PrismaService) {}

  private enrichBatch<
    T extends {
      jumlah_diproduksi: number;
      tanggal_expired: Date;
      keluar: { jumlah: number }[];
    },
  >(batch: T, batasHari: number = DEFAULT_BATAS_PERINGATAN_HARI) {
    const total_keluar = batch.keluar.reduce(
      (sum, item) => sum + item.jumlah,
      0,
    );
    const sisa_stok = batch.jumlah_diproduksi - total_keluar;
    const sisa_hari = calculateRemainingDays(batch.tanggal_expired);
    const status = calculateBatchStatus(
      sisa_stok,
      batch.tanggal_expired,
      batasHari,
    );

    return {
      ...batch,
      total_keluar,
      sisa_stok,
      sisa_hari,
      status,
    };
  }

  /**
   * D-05, D-07, R-08 (FEFO): daftar batch diurutkan berdasarkan tanggal_expired terdekat.
   */
  async findAll(query: ListBatchesQuery = {}) {
    const batasHari =
      query.batas_hari &&
      Number.isFinite(query.batas_hari) &&
      query.batas_hari >= 0
        ? Math.floor(query.batas_hari)
        : DEFAULT_BATAS_PERINGATAN_HARI;

    const batches = await this.prisma.batchProduksi.findMany({
      where: query.kode_produk ? { kode_produk: query.kode_produk } : undefined,
      include: {
        produk: true,
        keluar: {
          select: { jumlah: true },
        },
      },
      orderBy: [{ tanggal_expired: 'asc' }, { kode_batch: 'asc' }],
    });

    const enriched = batches.map((batch) => this.enrichBatch(batch, batasHari));

    if (query.status) {
      const target = query.status.toLowerCase();
      return enriched.filter((b) => b.status.toLowerCase() === target);
    }

    return enriched;
  }

  /**
   * D-08: daftar batch yang mendekati expired.
   */
  async findExpiring(batasHari: number = DEFAULT_BATAS_PERINGATAN_HARI) {
    return this.findAll({
      status: 'Mendekati expired',
      batas_hari: batasHari,
    });
  }

  /**
   * D-05, D-09: detail batch beserta material terpakai dan riwayat produk keluar.
   */
  async findOne(
    kodeBatch: string,
    batasHari: number = DEFAULT_BATAS_PERINGATAN_HARI,
  ) {
    const batch = await this.prisma.batchProduksi.findUnique({
      where: { kode_batch: kodeBatch },
      include: {
        produk: true,
        material: {
          orderBy: { id: 'asc' },
        },
        keluar: {
          orderBy: { tanggal: 'desc' },
        },
      },
    });

    if (!batch) {
      throw new NotFoundException(`Batch ${kodeBatch} tidak ditemukan`);
    }

    return this.enrichBatch(batch, batasHari);
  }

  /**
   * D-01, D-02, D-03, D-04, D-07, R-03, R-04, R-06: buat batch baru beserta materialnya.
   */
  async create(rawBody: unknown) {
    const parsed = createBatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validasi batch gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const input: CreateBatchInput = parsed.data;
    const tanggalProduksi = toUtcDateOnly(input.tanggal_produksi);

    const produk = await this.prisma.masterProduk.findUnique({
      where: { kode_produk: input.kode_produk },
    });
    if (!produk) {
      throw new NotFoundException(
        `Produk dengan kode ${input.kode_produk} tidak ditemukan`,
      );
    }

    const kodeBatch =
      input.kode_batch ?? (await this.generateNextKodeBatch(tanggalProduksi));

    const existing = await this.prisma.batchProduksi.findUnique({
      where: { kode_batch: kodeBatch },
    });
    if (existing) {
      throw new ConflictException(`Kode batch ${kodeBatch} sudah ada`);
    }

    const tanggalExpired = calculateExpiredDate(
      tanggalProduksi,
      produk.masa_simpan_hari,
    );
    const status = calculateBatchStatus(
      input.jumlah_diproduksi,
      tanggalExpired,
    );

    const created = await this.prisma.$transaction(async (tx) => {
      return tx.batchProduksi.create({
        data: {
          kode_batch: kodeBatch,
          tanggal_produksi: tanggalProduksi,
          kode_produk: input.kode_produk,
          jumlah_diproduksi: input.jumlah_diproduksi,
          jumlah_reject: input.jumlah_reject ?? 0,
          tanggal_expired: tanggalExpired,
          status,
          pelaksana: input.pelaksana,
          catatan: input.catatan ?? null,
          material:
            input.material && input.material.length > 0
              ? {
                  create: input.material.map((item) => ({
                    jenis: item.jenis,
                    kode_material: item.kode_material,
                    id_bahan_masuk: item.id_bahan_masuk ?? null,
                    jumlah_terpakai: new Prisma.Decimal(item.jumlah_terpakai),
                    jumlah_rusak: new Prisma.Decimal(item.jumlah_rusak ?? 0),
                  })),
                }
              : undefined,
        },
        include: {
          produk: true,
          material: true,
          keluar: {
            select: { jumlah: true },
          },
        },
      });
    });

    return this.enrichBatch(created);
  }

  /**
   * D-03, D-07: perbarui hasil produksi (jumlah diproduksi / reject / catatan).
   */
  async updateHasil(kodeBatch: string, rawBody: unknown) {
    const parsed = updateBatchResultSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validasi hasil produksi gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const input: UpdateBatchResultInput = parsed.data;
    const existing = await this.prisma.batchProduksi.findUnique({
      where: { kode_batch: kodeBatch },
      include: {
        keluar: {
          select: { jumlah: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Batch ${kodeBatch} tidak ditemukan`);
    }

    const totalKeluar = existing.keluar.reduce(
      (sum, item) => sum + item.jumlah,
      0,
    );
    const nextJumlahDiproduksi =
      input.jumlah_diproduksi ?? existing.jumlah_diproduksi;

    if (nextJumlahDiproduksi < totalKeluar) {
      throw new BadRequestException(
        `Jumlah diproduksi (${nextJumlahDiproduksi}) tidak boleh kurang dari total keluar (${totalKeluar})`,
      );
    }

    const sisaStok = nextJumlahDiproduksi - totalKeluar;
    const nextStatus = calculateBatchStatus(sisaStok, existing.tanggal_expired);

    const updated = await this.prisma.batchProduksi.update({
      where: { kode_batch: kodeBatch },
      data: {
        jumlah_diproduksi: nextJumlahDiproduksi,
        jumlah_reject: input.jumlah_reject ?? existing.jumlah_reject,
        catatan: input.catatan !== undefined ? input.catatan : existing.catatan,
        status: nextStatus,
      },
      include: {
        produk: true,
        material: true,
        keluar: {
          select: { jumlah: true },
        },
      },
    });

    return this.enrichBatch(updated);
  }

  private async generateNextKodeBatch(tanggalProduksi: Date): Promise<string> {
    const prefix = getKodeBatchPrefix(tanggalProduksi);
    const existing = await this.prisma.batchProduksi.findMany({
      where: {
        kode_batch: {
          startsWith: prefix,
        },
      },
      select: { kode_batch: true },
      orderBy: { kode_batch: 'desc' },
      take: 1,
    });

    if (existing.length === 0) {
      return formatKodeBatch(tanggalProduksi, 1);
    }

    const lastSuffix = Number(existing[0].kode_batch.slice(prefix.length));
    const nextNumber = Number.isFinite(lastSuffix) ? lastSuffix + 1 : 1;
    return formatKodeBatch(tanggalProduksi, nextNumber);
  }
}
