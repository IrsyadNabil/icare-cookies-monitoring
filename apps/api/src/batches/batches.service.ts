import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  CreateBatchInput,
  createBatchSchema,
  formatSuffixUkuran,
  gramDariNama,
  pcsPerKemasan,
} from '@cookies/shared';
import { z } from 'zod';
import {
  allocateFefoLots,
  extractBahanLogOrder,
} from '../common/fefo-allocation';
import {
  calculateDaysRemaining,
  calculateStockBalance,
  hitungSaldoLangsungLot,
  hitungSisaLot,
  roundStock,
} from '../common/stock-rules';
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
import { ulangiJikaBentrok } from '../common/ulangi-jika-bentrok';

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

export const addBatchMaterialSchema = z.object({
  jenis: z.enum(['bahan', 'kemasan', 'label', 'perlengkapan']),
  kode_material: z.string().trim().min(1, 'Kode material wajib dipilih'),
  id_bahan_masuk: z.coerce.number().int().positive().optional().nullable(),
  jumlah_terpakai: z.coerce
    .number()
    .positive('Jumlah terpakai harus lebih dari 0'),
  jumlah_rusak: z.coerce
    .number()
    .nonnegative('Jumlah rusak tidak boleh negatif')
    .default(0),
});

export type AddBatchMaterialInput = z.infer<typeof addBatchMaterialSchema>;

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
      hasil_kemasan?: Array<{
        id: number;
        kode_batch: string;
        kode_produk: string;
        kode_kemasan: string | null;
        jumlah_kemasan: number;
        produk?: { nama_produk: string } | null;
        keluar?: { jumlah: number }[];
      }>;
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
    const hasil_kemasan = (batch.hasil_kemasan ?? [])
      .map((h) => {
        const jumlah_keluar = (h.keluar ?? []).reduce(
          (sum, k) => sum + k.jumlah,
          0,
        );
        return {
          ...h,
          nama_produk: h.produk?.nama_produk ?? h.kode_produk,
          jumlah_keluar,
          sisa_kemasan: Math.max(0, h.jumlah_kemasan - jumlah_keluar),
        };
      })
      .sort((a, b) => {
        const ga = gramDariNama(a.nama_produk) ?? Number.MAX_SAFE_INTEGER;
        const gb = gramDariNama(b.nama_produk) ?? Number.MAX_SAFE_INTEGER;
        if (ga !== gb) return ga - gb;
        const nameCmp = a.nama_produk.localeCompare(b.nama_produk, 'id');
        if (nameCmp !== 0) return nameCmp;
        return a.id - b.id;
      });

    return {
      ...batch,
      hasil_kemasan,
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
      query.batas_hari && Number.isFinite(query.batas_hari) && query.batas_hari >= 0
        ? Math.floor(query.batas_hari)
        : DEFAULT_BATAS_PERINGATAN_HARI;

    const batches = await this.prisma.batchProduksi.findMany({
      where: {
        deleted_at: null,
        ...(query.kode_produk
          ? {
              OR: [
                { kode_produk: query.kode_produk },
                {
                  hasil_kemasan: {
                    some: {
                      kode_produk: query.kode_produk,
                      deleted_at: null,
                    },
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        produk: true,
        keluar: {
          where: { deleted_at: null },
          select: { jumlah: true },
        },
        hasil_kemasan: {
          where: { deleted_at: null },
          include: {
            produk: true,
            keluar: {
              where: { deleted_at: null },
              select: { jumlah: true },
            },
          },
          orderBy: { id: 'asc' },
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
  async findOne(kodeBatch: string, batasHari: number = DEFAULT_BATAS_PERINGATAN_HARI) {
    const batch = await this.prisma.batchProduksi.findUnique({
      where: { kode_batch: kodeBatch },
      include: {
        produk: true,
        material: {
          where: { deleted_at: null },
          orderBy: { id: 'asc' },
        },
        keluar: {
          where: { deleted_at: null },
          include: {
            hasilKemasan: {
              include: { produk: true },
            },
          },
          orderBy: { tanggal: 'desc' },
        },
        hasil_kemasan: {
          where: { deleted_at: null },
          include: {
            produk: true,
            keluar: {
              where: { deleted_at: null },
              select: { jumlah: true },
            },
          },
          orderBy: { id: 'asc' },
        },
      },
    });

    if (!batch || batch.deleted_at) {
      throw new NotFoundException(`Batch ${kodeBatch} tidak ditemukan`);
    }

    return this.enrichBatch(batch, batasHari);
  }

  async delete(kodeBatch: string, userId = 1) {
    return this.prisma.$transaction(
      async (tx) => {
        const batch = await tx.batchProduksi.findUnique({
          where: { kode_batch: kodeBatch },
        });
        if (!batch || batch.deleted_at) {
          throw new NotFoundException(`Batch ${kodeBatch} tidak ditemukan`);
        }

        const [materialCount, keluarCount] = await Promise.all([
          tx.pemakaianMaterialBatch.count({
            where: { kode_batch: kodeBatch, deleted_at: null },
          }),
          tx.produkKeluar.count({
            where: { kode_batch: kodeBatch, deleted_at: null },
          }),
        ]);
        if (materialCount > 0) {
          throw new ConflictException(
            `Batch ${kodeBatch} tidak dapat dihapus karena masih memiliki riwayat pemakaian material.`,
          );
        }
        if (keluarCount > 0) {
          throw new ConflictException(
            `Batch ${kodeBatch} tidak dapat dihapus karena masih memiliki riwayat produk keluar.`,
          );
        }

        const deletedAt = new Date();
        await tx.batchProduksi.update({
          where: { kode_batch: kodeBatch },
          data: { deleted_at: deletedAt, deleted_by: userId },
        });
        await tx.logAktivitas.create({
          data: {
            pengguna: userId,
            aksi: 'HAPUS_BATCH',
            data_lama: {
              kode_batch: batch.kode_batch,
              kode_produk: batch.kode_produk,
              jumlah_diproduksi: batch.jumlah_diproduksi,
              jumlah_reject: batch.jumlah_reject,
              pelaksana: batch.pelaksana,
            },
            data_baru: {
              kode_batch: batch.kode_batch,
              deleted_at: deletedAt.toISOString(),
              deleted_by: userId,
            },
          },
        });
        return { kode_batch: kodeBatch, deleted: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  /**
   * D-01, D-02, D-03, D-04, D-07, R-03, R-04, R-06: buat batch baru beserta materialnya.
   */
  async create(rawBody: unknown) {
    const [batch] = await this.createBanyak([rawBody]);
    return batch;
  }

  // 1 atau lebih varian/kemasan disimpan sekaligus: kalau satu gagal, semuanya batal
  async createBanyak(
    rawList: unknown,
    options?: { satuBatchInduk?: boolean },
  ) {
    const satuBatchInduk = Boolean(options?.satuBatchInduk);
    if (!Array.isArray(rawList) || rawList.length < 1) {
      throw new BadRequestException('Isi minimal 1 varian produk.');
    }

    const siapSimpan = await Promise.all(
      rawList.map(async (rawBody: unknown) => {
    const parsed = createBatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: parsed.error.issues[0]?.message ?? 'Validasi batch gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const input: CreateBatchInput = parsed.data;
    const tanggalProduksi = toUtcDateOnly(input.tanggal_produksi);

    const produk = await this.prisma.masterProduk.findUnique({
      where: { kode_produk: input.kode_produk },
    });
    if (!produk || produk.deleted_at) {
      throw new NotFoundException(
        `Produk dengan kode ${input.kode_produk} tidak ditemukan`,
      );
    }

    const jumlahReject = input.jumlah_reject ?? 0;
    if (
      input.satuan_hasil !== 'kemasan' &&
      jumlahReject > input.jumlah_diproduksi
    ) {
      throw new BadRequestException(
        'Jumlah reject tidak boleh melebihi jumlah diproduksi.',
      );
    }

    if (input.hasil_kemasan && input.hasil_kemasan.length > 0) {
      const totalHasilKemasan = input.hasil_kemasan.reduce(
        (sum, h) => sum + h.jumlah_kemasan,
        0,
      );
      if (totalHasilKemasan !== input.jumlah_diproduksi) {
        throw new BadRequestException(
          `Total varian kemasan (${totalHasilKemasan}) harus sama dengan jumlah diproduksi (${input.jumlah_diproduksi}).`,
        );
      }
      for (const h of input.hasil_kemasan) {
        const varianProduk = await this.prisma.masterProduk.findUnique({
          where: { kode_produk: h.kode_produk },
        });
        if (!varianProduk || varianProduk.deleted_at) {
          throw new NotFoundException(
            `Varian produk dengan kode ${h.kode_produk} tidak ditemukan`,
          );
        }
      }
    }

    const tanggalExpired = calculateExpiredDate(
      tanggalProduksi,
      produk.masa_simpan_hari,
    );
    const status = calculateBatchStatus(input.jumlah_diproduksi, tanggalExpired);

        return { input, produk, tanggalProduksi, jumlahReject, tanggalExpired, status };
      }),
    );
    if (
      !satuBatchInduk &&
      new Set(siapSimpan.map((b) => b.input.kode_produk)).size !== siapSimpan.length
    ) {
      throw new BadRequestException('Varian produk tidak boleh sama.');
    }

    // Serializable: mencegah konflik kode_batch & stok minus saat input bersamaan
    const created = await ulangiJikaBentrok(() => this.prisma.$transaction(
      async (tx) => {
        const hasil: Prisma.BatchProduksiGetPayload<{
          include: {
            produk: true;
            material: true;
            keluar: { select: { jumlah: true } };
            hasil_kemasan: {
              include: {
                produk: true;
                keluar: { select: { jumlah: true } };
              };
            };
          };
        }>[] = [];
        const baseKode =
          satuBatchInduk && siapSimpan.length > 1
            ? await this.generateNextKodeBatch(siapSimpan[0].tanggalProduksi, tx)
            : null;
        const usedSuffixes = new Set<string>();
        // Berurutan, supaya cek stok varian kedua sudah menghitung pemakaian varian pertama
        for (let idx = 0; idx < siapSimpan.length; idx += 1) {
        const { input, produk, tanggalProduksi, jumlahReject, tanggalExpired, status } = siapSimpan[idx];
        let kodeBatch: string;
        if (input.kode_batch) {
          kodeBatch = input.kode_batch;
        } else if (baseKode) {
          const rawSuffix =
            input.suffix_kemasan ||
            formatSuffixUkuran(produk.nama_produk) ||
            String(idx + 1);
          let suffix = rawSuffix;
          if (usedSuffixes.has(suffix)) {
            suffix = `${rawSuffix}${idx + 1}`;
          }
          usedSuffixes.add(suffix);
          kodeBatch = `${baseKode}-${suffix}`;
        } else {
          kodeBatch = await this.generateNextKodeBatch(tanggalProduksi, tx);
        }

        const existing = await tx.batchProduksi.findUnique({
          where: { kode_batch: kodeBatch },
        });
        if (existing) {
          throw new ConflictException(`Kode batch ${kodeBatch} sudah ada`);
        }

        // Tolak pemakaian lot tidak valid/kedaluwarsa dan stok negatif.
        await this.cekLotBahan(tx, input.material ?? []);
        await this.cekStokMaterial(tx, input.material ?? []);

        if (input.satuan_hasil === 'kemasan') {
          const kemasanDipakai = (input.material ?? [])
            .filter((m) => m.jenis === 'kemasan')
            .reduce((sum, m) => sum + m.jumlah_terpakai, 0);
          if (kemasanDipakai > 0 && kemasanDipakai < input.jumlah_diproduksi) {
            throw new BadRequestException(
              `Jumlah kemasan terpakai (${kemasanDipakai}) tidak boleh kurang dari hasil produk jadi (${input.jumlah_diproduksi} kemasan).`,
            );
          }
        } else {
          const isi = await this.hitungIsiKemasan(tx, input.material ?? [], true);
          if (isi > input.jumlah_diproduksi) {
            throw new BadRequestException(
              `Isi kemasan ${isi} pcs melebihi cookies yang bagus (${input.jumlah_diproduksi} pcs).`,
            );
          }
        }

        hasil.push(await tx.batchProduksi.create({
          data: {
            kode_batch: kodeBatch,
            tanggal_produksi: tanggalProduksi,
            kode_produk: input.kode_produk,
            jumlah_diproduksi: input.jumlah_diproduksi,
            jumlah_reject: jumlahReject,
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
          hasil_kemasan:
            input.hasil_kemasan && input.hasil_kemasan.length > 0
              ? {
                  create: input.hasil_kemasan.map((h) => ({
                    kode_produk: h.kode_produk,
                    kode_kemasan: h.kode_kemasan ?? null,
                    jumlah_kemasan: h.jumlah_kemasan,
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
          hasil_kemasan: {
            where: { deleted_at: null },
            include: {
              produk: true,
              keluar: {
                where: { deleted_at: null },
                select: { jumlah: true },
              },
            },
            orderBy: { id: 'asc' },
          },
        },
      }));
        }
        return hasil;
    }, { isolationLevel: 'Serializable' }));

    return Promise.all(created.map((row) => this.enrichBatch(row)));
  }

  /**
   * D-03, D-07: perbarui hasil produksi (jumlah diproduksi / reject / catatan).
   */
  async updateHasil(kodeBatch: string, rawBody: unknown, userId = 1) {
    const parsed = updateBatchResultSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validasi hasil produksi gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const input: UpdateBatchResultInput = parsed.data;
    // Total keluar dibaca di dalam transaksi serializable agar input produk keluar
    // yang bersamaan tidak membuat stok negatif.
    const updated = await ulangiJikaBentrok(() =>
      this.prisma.$transaction(
        async (tx) => {
          const existing = await tx.batchProduksi.findUnique({
            where: { kode_batch: kodeBatch },
            include: {
              keluar: {
                where: { deleted_at: null },
                select: { jumlah: true },
              },
              hasil_kemasan: {
                where: { deleted_at: null },
                orderBy: { id: 'asc' },
                include: {
                  keluar: {
                    where: { deleted_at: null },
                    select: { jumlah: true },
                  },
                },
              },
            },
          });

          if (!existing || existing.deleted_at) {
            throw new NotFoundException(`Batch ${kodeBatch} tidak ditemukan`);
          }

          const hasilKemasanList = existing.hasil_kemasan ?? [];
          const totalKeluar = existing.keluar.reduce(
            (sum, item) => sum + item.jumlah,
            0,
          );
          const nextJumlahDiproduksi =
            input.jumlah_diproduksi ?? existing.jumlah_diproduksi;

          if (
            hasilKemasanList.length > 1 &&
            input.jumlah_diproduksi !== undefined &&
            input.jumlah_diproduksi !== existing.jumlah_diproduksi
          ) {
            throw new BadRequestException(
              'Jumlah total batch multi-varian tidak dapat diubah langsung agar rincian tiap varian tetap sinkron.',
            );
          }

          if (nextJumlahDiproduksi < totalKeluar) {
            throw new BadRequestException(
              `Jumlah diproduksi (${nextJumlahDiproduksi}) tidak boleh kurang dari total keluar (${totalKeluar})`,
            );
          }

          if (
            (input.jumlah_reject ?? existing.jumlah_reject) >
            nextJumlahDiproduksi
          ) {
            throw new BadRequestException(
              'Jumlah reject tidak boleh melebihi jumlah diproduksi.',
            );
          }

          // Data lama (isi sudah melebihi hasil) tidak ikut diblokir; lewati pada batch satuan kemasan
          if (
            hasilKemasanList.length === 0 &&
            nextJumlahDiproduksi < existing.jumlah_diproduksi
          ) {
            const terpasang = await tx.pemakaianMaterialBatch.findMany({
              where: { kode_batch: kodeBatch, jenis: 'kemasan', deleted_at: null },
            });
            const isi = await this.hitungIsiKemasan(
              tx,
              terpasang.map((m) => ({
                jenis: m.jenis,
                kode_material: m.kode_material,
                jumlah_terpakai: Number(m.jumlah_terpakai),
              })),
              false,
            );
            if (isi <= existing.jumlah_diproduksi && isi > nextJumlahDiproduksi) {
              throw new BadRequestException(
                `Sudah ${isi} pcs yang masuk kemasan, jumlah produk jadi tidak boleh di bawah itu.`,
              );
            }
          }

          if (
            hasilKemasanList.length === 1 &&
            input.jumlah_diproduksi !== undefined &&
            input.jumlah_diproduksi !== existing.jumlah_diproduksi
          ) {
            await tx.hasilKemasanBatch.update({
              where: { id: hasilKemasanList[0].id },
              data: { jumlah_kemasan: nextJumlahDiproduksi },
            });
          }

          const sisaStok = nextJumlahDiproduksi - totalKeluar;
          const nextStatus = calculateBatchStatus(
            sisaStok,
            existing.tanggal_expired,
          );

          const row = await tx.batchProduksi.update({
            where: { kode_batch: kodeBatch },
            data: {
              jumlah_diproduksi: nextJumlahDiproduksi,
              jumlah_reject: input.jumlah_reject ?? existing.jumlah_reject,
              catatan:
                input.catatan !== undefined ? input.catatan : existing.catatan,
              status: nextStatus,
            },
            include: {
              produk: true,
              material: {
                where: { deleted_at: null },
                orderBy: { id: 'asc' },
              },
              keluar: {
                where: { deleted_at: null },
                include: {
                  hasilKemasan: {
                    include: { produk: true },
                  },
                },
                orderBy: { tanggal: 'desc' },
              },
              hasil_kemasan: {
                where: { deleted_at: null },
                include: {
                  produk: true,
                  keluar: {
                    where: { deleted_at: null },
                    select: { jumlah: true },
                  },
                },
                orderBy: { id: 'asc' },
              },
            },
          });
          await tx.logAktivitas.create({
            data: {
              pengguna: userId,
              aksi: 'UBAH_HASIL_BATCH',
              data_lama: {
                kode_batch: existing.kode_batch,
                jumlah_diproduksi: existing.jumlah_diproduksi,
                jumlah_reject: existing.jumlah_reject,
                catatan: existing.catatan,
              },
              data_baru: {
                kode_batch: row.kode_batch,
                jumlah_diproduksi: row.jumlah_diproduksi,
                jumlah_reject: row.jumlah_reject,
                catatan: row.catatan,
              },
            },
          });
          return row;
        },
        { isolationLevel: 'Serializable' },
      ),
    );

    return this.enrichBatch(updated);
  }

  /**
   * Lengkapi / tambah catatan pemakaian material pada batch produksi yang sudah ada.
   */
  async addMaterial(kodeBatch: string, rawBody: unknown, userId = 1) {
    const parsed = addBatchMaterialSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validasi pemakaian material gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const input: AddBatchMaterialInput = parsed.data;
    const kodeMaterial = input.kode_material.trim().toUpperCase();

    const updated = await ulangiJikaBentrok(() =>
      this.prisma.$transaction(
        async (tx) => {
          const batch = await tx.batchProduksi.findUnique({
            where: { kode_batch: kodeBatch },
            include: {
              hasil_kemasan: {
                where: { deleted_at: null },
                select: { id: true },
              },
            },
          });
          if (!batch || batch.deleted_at) {
            throw new NotFoundException(`Batch ${kodeBatch} tidak ditemukan`);
          }

          const materialItem = [
            {
              jenis: input.jenis,
              kode_material: kodeMaterial,
              id_bahan_masuk: input.id_bahan_masuk ?? null,
              jumlah_terpakai: input.jumlah_terpakai,
              jumlah_rusak: input.jumlah_rusak ?? 0,
            },
          ];
          await this.cekStokMaterial(tx, materialItem);
          await this.cekLotBahan(tx, materialItem);
          if (
            input.jenis === 'kemasan' &&
            (batch.hasil_kemasan?.length ?? 0) === 0
          ) {
            const terpasang = await tx.pemakaianMaterialBatch.findMany({
              where: { kode_batch: kodeBatch, jenis: 'kemasan', deleted_at: null },
            });
            const isi = await this.hitungIsiKemasan(
              tx,
              [
                ...terpasang.map((m) => ({
                  jenis: m.jenis,
                  kode_material: m.kode_material,
                  jumlah_terpakai: Number(m.jumlah_terpakai),
                })),
                ...materialItem,
              ],
              true,
            );
            if (isi > batch.jumlah_diproduksi) {
              throw new BadRequestException(
                `Isi kemasan ${isi} pcs melebihi cookies yang bagus (${batch.jumlah_diproduksi} pcs).`,
              );
            }
          }

          const created = await tx.pemakaianMaterialBatch.create({
            data: {
              kode_batch: kodeBatch,
              jenis: input.jenis,
              kode_material: kodeMaterial,
              id_bahan_masuk: input.id_bahan_masuk ?? null,
              jumlah_terpakai: new Prisma.Decimal(input.jumlah_terpakai),
              jumlah_rusak: new Prisma.Decimal(input.jumlah_rusak ?? 0),
            },
          });

          await tx.logAktivitas.create({
            data: {
              pengguna: userId,
              aksi: 'TAMBAH_MATERIAL_BATCH',
              data_baru: {
                id: created.id,
                kode_batch: kodeBatch,
                jenis: input.jenis,
                kode_material: kodeMaterial,
                jumlah_terpakai: input.jumlah_terpakai,
                jumlah_rusak: input.jumlah_rusak ?? 0,
              },
            },
          });

          return tx.batchProduksi.findUniqueOrThrow({
            where: { kode_batch: kodeBatch },
            include: {
              produk: true,
              material: {
                where: { deleted_at: null },
                orderBy: { id: 'asc' },
              },
              keluar: {
                where: { deleted_at: null },
                include: {
                  hasilKemasan: {
                    include: { produk: true },
                  },
                },
                orderBy: { tanggal: 'desc' },
              },
              hasil_kemasan: {
                where: { deleted_at: null },
                include: {
                  produk: true,
                  keluar: {
                    where: { deleted_at: null },
                    select: { jumlah: true },
                  },
                },
                orderBy: { id: 'asc' },
              },
            },
          });
        },
        { isolationLevel: 'Serializable' },
      ),
    );

    return this.enrichBatch(updated);
  }

  private todayJakartaIso(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
    }).format(new Date());
  }

  // Total pcs cookies yang masuk ke kemasan (berat dibaca dari nama kemasan)
  private async hitungIsiKemasan(
    tx: Prisma.TransactionClient,
    material: { jenis: string; kode_material: string; jumlah_terpakai: number }[],
    wajibAdaBerat: boolean,
  ) {
    let total = 0;
    for (const m of material) {
      if (m.jenis !== 'kemasan') continue;
      const kemasan = await tx.masterKemasan.findUnique({
        where: { kode_kemasan: m.kode_material },
      });
      const isi = kemasan ? pcsPerKemasan(kemasan.nama_ukuran) : null;
      if (isi === null) {
        if (!wajibAdaBerat) continue;
        throw new BadRequestException(
          `Berat kemasan ${m.kode_material} belum diisi. Lengkapi di menu Kemasan & Label.`,
        );
      }
      total += isi * m.jumlah_terpakai;
    }
    return total;
  }

  // D-09: lot yang dipilih harus milik bahan yang dipakai, belum kedaluwarsa, dan saldonya cukup
  private async cekLotBahan(
    tx: Prisma.TransactionClient,
    material: CreateBatchInput['material'],
  ) {
    const todayIso = this.todayJakartaIso();
    const kebutuhanPerLot = new Map<
      string,
      { kode: string; idMasuk: number; jumlah: number }
    >();
    const kodeList = new Set<string>();

    for (const m of material ?? []) {
      if (!m.id_bahan_masuk) continue;
      if (m.jenis !== 'bahan') {
        throw new BadRequestException(
          `Lot bahan tidak sesuai untuk ${m.kode_material}.`,
        );
      }
      const key = `${m.kode_material}:${m.id_bahan_masuk}`;
      const qty = roundStock(m.jumlah_terpakai + (m.jumlah_rusak ?? 0));
      const prev = kebutuhanPerLot.get(key);
      kebutuhanPerLot.set(key, {
        kode: m.kode_material,
        idMasuk: m.id_bahan_masuk,
        jumlah: roundStock((prev?.jumlah ?? 0) + qty),
      });
      kodeList.add(m.kode_material);
    }

    if (kebutuhanPerLot.size === 0) return;

    const dataByKode = new Map<
      string,
      {
        lotMasuk: Array<{
          id: number;
          kode_bahan: string;
          no_lot?: string | null;
          tanggal: Date;
          tgl_kedaluwarsa: Date | null;
          jumlah: Prisma.Decimal | number | string;
        }>;
        pemakaianRows: Array<{
          id: number;
          id_bahan_masuk: number | null;
          jumlah_terpakai: Prisma.Decimal | number | string;
          jumlah_rusak: Prisma.Decimal | number | string;
          batch: { tanggal_produksi: Date };
        }>;
        penyesuaianRows: Array<{
          id: number;
          tanggal: Date;
          selisih: Prisma.Decimal | number | string;
          alasan: string;
        }>;
      }
    >();

    for (const kode of kodeList) {
      const [lotMasuk, pemakaianRows, penyesuaianRows] = await Promise.all([
        tx.bahanMasuk.findMany({
          where: { kode_bahan: kode, deleted_at: null },
        }),
        tx.pemakaianMaterialBatch.findMany({
          where: { jenis: 'bahan', kode_material: kode, deleted_at: null },
          select: {
            id: true,
            id_bahan_masuk: true,
            jumlah_terpakai: true,
            jumlah_rusak: true,
            batch: { select: { tanggal_produksi: true } },
          },
        }),
        tx.penyesuaianStok.findMany({
          where: { jenis_item: 'bahan', kode_item: kode, deleted_at: null },
          select: {
            id: true,
            tanggal: true,
            selisih: true,
            alasan: true,
          },
        }),
      ]);
      dataByKode.set(kode, { lotMasuk, pemakaianRows, penyesuaianRows });
    }

    for (const { kode, idMasuk, jumlah } of kebutuhanPerLot.values()) {
      const data = dataByKode.get(kode)!;
      const lot = data.lotMasuk.find((l) => l.id === idMasuk);
      if (!lot || lot.kode_bahan !== kode) {
        throw new BadRequestException(`Lot bahan tidak sesuai untuk ${kode}.`);
      }

      if (lot.tgl_kedaluwarsa) {
        const expStr = lot.tgl_kedaluwarsa.toISOString().slice(0, 10);
        if (calculateDaysRemaining(expStr, todayIso) <= 0) {
          throw new BadRequestException(
            `Lot bahan ${kode} (${lot.no_lot ?? `#${lot.id}`}) sudah kedaluwarsa (${expStr}) dan tidak boleh digunakan untuk produksi.`,
          );
        }
      }

      const usedOnLot = roundStock(
        data.pemakaianRows
          .filter((p) => p.id_bahan_masuk === lot.id)
          .reduce(
            (sum, p) =>
              sum + Number(p.jumlah_terpakai) + Number(p.jumlah_rusak ?? 0),
            0,
          ),
      );
      const saldoLangsung = hitungSaldoLangsungLot(
        Number(lot.jumlah),
        usedOnLot,
      );
      const sisaFefoMap = hitungSisaLot(
        data.lotMasuk.map((l) => ({
          id: l.id,
          tanggal: l.tanggal.toISOString().slice(0, 10),
          jumlah: Number(l.jumlah),
          tgl_kedaluwarsa: l.tgl_kedaluwarsa
            ? l.tgl_kedaluwarsa.toISOString().slice(0, 10)
            : null,
        })),
        data.pemakaianRows.map((p) => ({
          tanggal: p.batch.tanggal_produksi.toISOString().slice(0, 10),
          jumlah: roundStock(
            Number(p.jumlah_terpakai) + Number(p.jumlah_rusak ?? 0),
          ),
          idLot: p.id_bahan_masuk,
        })),
        data.penyesuaianRows.map((s) => ({
          tanggal: s.tanggal.toISOString().slice(0, 10),
          selisih: Number(s.selisih),
          alasan: s.alasan,
        })),
      );
      const tersedia = Math.max(
        0,
        roundStock(
          Math.min(saldoLangsung, sisaFefoMap.get(lot.id) ?? saldoLangsung),
        ),
      );
      const labelLot = lot.no_lot ?? `#${lot.id}`;

      if (tersedia <= 0) {
        throw new BadRequestException(
          `Stok lot ${labelLot} (${kode}) sudah habis (sisa 0).`,
        );
      }
      if (jumlah > tersedia) {
        throw new BadRequestException(
          `Stok lot ${labelLot} (${kode}) tidak cukup. Dibutuhkan ${jumlah}, tersedia ${tersedia}.`,
        );
      }
    }
  }

  // R-01: sisa = masuk - terpakai - rusak + penyesuaian
  private async cekStokMaterial(
    tx: Prisma.TransactionClient,
    material: CreateBatchInput['material'],
  ) {
    // Jumlahkan dulu, karena barang yang sama bisa diisi di dua baris
    const dibutuhkan = new Map<
      string,
      {
        jenis: 'bahan' | 'kemasan' | 'label' | 'perlengkapan';
        kode: string;
        jumlah: number;
      }
    >();
    for (const m of material) {
      const kunci = `${m.jenis}:${m.kode_material}`;
      const jumlah = m.jumlah_terpakai + (m.jumlah_rusak ?? 0);
      const lama = dibutuhkan.get(kunci)?.jumlah ?? 0;
      dibutuhkan.set(kunci, {
        jenis: m.jenis,
        kode: m.kode_material,
        jumlah: lama + jumlah,
      });
    }

    for (const { jenis, kode, jumlah } of dibutuhkan.values()) {
      const master =
        jenis === 'bahan'
          ? await tx.masterBahan.findUnique({
              where: { kode_bahan: kode },
              select: { deleted_at: true },
            })
          : jenis === 'kemasan'
            ? await tx.masterKemasan.findUnique({
                where: { kode_kemasan: kode },
                select: { deleted_at: true },
              })
            : jenis === 'label'
              ? await tx.masterLabel.findUnique({
                  where: { kode_label: kode },
                  select: { deleted_at: true },
                })
              : await tx.masterPerlengkapan.findUnique({
                  where: { kode_perlengkapan: kode },
                  select: { deleted_at: true },
                });
      if (!master || master.deleted_at) {
        throw new BadRequestException(
          `Material ${jenis} ${kode} tidak ditemukan atau sudah dihapus.`,
        );
      }

      if (jenis === 'bahan') {
        const [lotMasuk, pemakaianRows, penyesuaianRows, logRows] =
          await Promise.all([
            tx.bahanMasuk.findMany({
              where: { kode_bahan: kode, deleted_at: null },
            }),
            tx.pemakaianMaterialBatch.findMany({
              where: {
                jenis: 'bahan',
                kode_material: kode,
                deleted_at: null,
              },
              select: {
                id: true,
                id_bahan_masuk: true,
                jumlah_terpakai: true,
                jumlah_rusak: true,
                batch: { select: { tanggal_produksi: true } },
              },
            }),
            tx.penyesuaianStok.findMany({
              where: {
                jenis_item: 'bahan',
                kode_item: kode,
                deleted_at: null,
              },
              select: {
                id: true,
                kode_item: true,
                tanggal: true,
                selisih: true,
                alasan: true,
              },
            }),
            tx.logAktivitas.findMany({
              where: {
                aksi: { in: ['CATAT_BAHAN_MASUK', 'PENYESUAIAN_STOK'] },
              },
              select: { id: true, waktu: true, aksi: true, data_baru: true },
              orderBy: { id: 'asc' },
            }),
          ]);

        const totalMasuk = (lotMasuk ?? []).reduce(
          (sum, lot) => sum + Number(lot.jumlah),
          0,
        );
        const totalTerpakai = (pemakaianRows ?? []).reduce(
          (sum, p) => sum + Number(p.jumlah_terpakai),
          0,
        );
        const totalRusak = (pemakaianRows ?? []).reduce(
          (sum, p) => sum + Number(p.jumlah_rusak ?? 0),
          0,
        );
        const totalPenyesuaian = (penyesuaianRows ?? []).reduce(
          (sum, s) => sum + Number(s.selisih),
          0,
        );
        const sisa = calculateStockBalance({
          totalMasuk,
          totalTerpakai,
          totalRusak,
          totalPenyesuaian,
        });

        const logOrder = extractBahanLogOrder(logRows ?? []);
        const todayIso = this.todayJakartaIso();
        const fefoLots = allocateFefoLots({
          masukList: (lotMasuk ?? []).map((lot) => ({
            id: lot.id,
            tanggal: lot.tanggal.toISOString().slice(0, 10),
            jumlah: Number(lot.jumlah),
            tgl_kedaluwarsa: lot.tgl_kedaluwarsa
              ? lot.tgl_kedaluwarsa.toISOString().slice(0, 10)
              : null,
            orderKey: logOrder.masukOrder.get(lot.id),
          })),
          pemakaianList: (pemakaianRows ?? []).map((p) => ({
            id: p.id,
            tanggal: p.batch.tanggal_produksi.toISOString().slice(0, 10),
            id_bahan_masuk: p.id_bahan_masuk,
            jumlah_terpakai: Number(p.jumlah_terpakai),
            jumlah_rusak: Number(p.jumlah_rusak),
          })),
          penyesuaianList: (penyesuaianRows ?? []).map((s) => ({
            id: s.id,
            tanggal: s.tanggal.toISOString().slice(0, 10),
            selisih: Number(s.selisih),
            alasan: s.alasan,
            orderKey: logOrder.getPenyesuaianOrder({
              id: s.id,
              kode_item: s.kode_item,
              selisih: Number(s.selisih),
              alasan: s.alasan,
            }),
          })),
          referenceDate: todayIso,
        });

        const stokKedaluwarsa = roundStock(
          fefoLots
            .filter(
              (l) => l.perkiraan_sisa > 0 && l.expiry_status === 'kedaluwarsa',
            )
            .reduce((acc, l) => acc + l.perkiraan_sisa, 0),
        );

        const stokLayakPakai = Math.max(0, roundStock(sisa - stokKedaluwarsa));
        if (stokKedaluwarsa > 0 && jumlah > stokLayakPakai) {
          if (stokLayakPakai <= 0) {
            throw new BadRequestException(
              `Bahan baku ${kode} sudah kedaluwarsa (${stokKedaluwarsa}) dan tidak memiliki stok layak pakai. Pisahkan atau musnahkan stok kedaluwarsa lalu tambah stok baru terlebih dahulu.`,
            );
          }
          throw new BadRequestException(
            `Stok layak pakai bahan baku ${kode} tidak cukup. Dibutuhkan ${jumlah}, layak pakai ${stokLayakPakai} (${stokKedaluwarsa} sudah kedaluwarsa dan tidak boleh dipakai).`,
          );
        }

        if (jumlah > sisa) {
          throw new BadRequestException(
            `Stok bahan baku ${kode} tidak cukup. Dibutuhkan ${jumlah}, sisa ${sisa}.`,
          );
        }
        continue;
      }

      const masuk =
        jenis === 'kemasan'
          ? await tx.kemasanMasuk.aggregate({
              where: { kode_kemasan: kode, deleted_at: null },
              _sum: { jumlah: true },
            })
          : jenis === 'label'
            ? await tx.labelMasuk.aggregate({
                where: { kode_label: kode, deleted_at: null },
                _sum: { jumlah: true },
              })
            : await tx.perlengkapanMasuk.aggregate({
                where: { kode_perlengkapan: kode, deleted_at: null },
                _sum: { jumlah: true },
              });
      const pakai = await tx.pemakaianMaterialBatch.aggregate({
        where: { jenis, kode_material: kode, deleted_at: null },
        _sum: { jumlah_terpakai: true, jumlah_rusak: true },
      });
      const koreksi = await tx.penyesuaianStok.aggregate({
        where: { jenis_item: jenis, kode_item: kode, deleted_at: null },
        _sum: { selisih: true },
      });

      const sisa = calculateStockBalance({
        totalMasuk: Number(masuk._sum.jumlah ?? 0),
        totalTerpakai: Number(pakai._sum.jumlah_terpakai ?? 0),
        totalRusak: Number(pakai._sum.jumlah_rusak ?? 0),
        totalPenyesuaian: Number(koreksi._sum.selisih ?? 0),
      });

      if (jumlah > sisa) {
        throw new BadRequestException(
          `Stok ${jenis} ${kode} tidak cukup. Dibutuhkan ${jumlah}, sisa ${sisa}.`,
        );
      }
    }
  }

  /**
   * Perkiraan kode untuk ditampilkan di form. Kode final tetap ditentukan saat
   * menyimpan, karena orang lain bisa menyimpan batch lebih dulu.
   */
  async previewKodeBatch(tanggal?: string) {
    const date = new Date(`${tanggal}T00:00:00Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(tanggal ?? '') ||
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== tanggal
    ) {
      throw new BadRequestException('Tanggal harus berformat YYYY-MM-DD.');
    }
    return { kode_batch: await this.generateNextKodeBatch(date, this.prisma) };
  }

  private async generateNextKodeBatch(
    tanggalProduksi: Date,
    tx: Prisma.TransactionClient,
  ): Promise<string> {
    const prefix = getKodeBatchPrefix(tanggalProduksi);
    const existing = await tx.batchProduksi.findMany({
      where: {
        kode_batch: {
          startsWith: prefix,
        },
      },
      select: { kode_batch: true },
    });

    // Dibandingkan sebagai angka: urutan teks menganggap "-100" lebih kecil dari "-99"
    // Mendukung sub-batch berakhiran ukuran seperti CKJ-261231-01-250G
    const lastNumber = existing.reduce((max, row) => {
      const match = row.kode_batch.slice(prefix.length).match(/^(\d+)/);
      const seq = match ? Number(match[1]) : 0;
      return Number.isInteger(seq) && seq > max ? seq : max;
    }, 0);
    return formatKodeBatch(tanggalProduksi, lastNumber + 1);
  }
}