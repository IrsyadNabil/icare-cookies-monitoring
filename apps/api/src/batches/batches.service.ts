import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CreateBatchInput, createBatchSchema } from '@cookies/shared';
import { z } from 'zod';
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
      query.batas_hari && Number.isFinite(query.batas_hari) && query.batas_hari >= 0
        ? Math.floor(query.batas_hari)
        : DEFAULT_BATAS_PERINGATAN_HARI;

    const batches = await this.prisma.batchProduksi.findMany({
      where: {
        deleted_at: null,
        ...(query.kode_produk ? { kode_produk: query.kode_produk } : {}),
      },
      include: {
        produk: true,
        keluar: {
          where: { deleted_at: null },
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
          orderBy: { tanggal: 'desc' },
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
    const parsed = createBatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      const errors = parsed.error.flatten().fieldErrors;
      // Form web hanya menampilkan `message`, jadi alasan soal material ditaruh di sini
      throw new BadRequestException({
        message: errors.material?.[0] ?? 'Validasi batch gagal',
        errors,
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
    if (jumlahReject > input.jumlah_diproduksi) {
      throw new BadRequestException(
        'Jumlah reject tidak boleh melebihi jumlah diproduksi.',
      );
    }

    const tanggalExpired = calculateExpiredDate(
      tanggalProduksi,
      produk.masa_simpan_hari,
    );
    const status = calculateBatchStatus(input.jumlah_diproduksi, tanggalExpired);

    // Serializable: mencegah konflik kode_batch & stok minus saat input bersamaan
    const created = await ulangiJikaBentrok(() => this.prisma.$transaction(
      async (tx) => {
        const kodeBatch =
          input.kode_batch ?? (await this.generateNextKodeBatch(tanggalProduksi, tx));

        const existing = await tx.batchProduksi.findUnique({
          where: { kode_batch: kodeBatch },
        });
        if (existing) {
          throw new ConflictException(`Kode batch ${kodeBatch} sudah ada`);
        }

        // Tolak pemakaian material & lot yang tidak valid atau melebihi saldo aktual.
        await this.cekStokMaterial(tx, input.material);

        return tx.batchProduksi.create({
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
          material: {
            create: input.material.map((item) => ({
              jenis: item.jenis,
              kode_material: item.kode_material,
              id_bahan_masuk: item.id_bahan_masuk ?? null,
              jumlah_terpakai: new Prisma.Decimal(item.jumlah_terpakai),
              jumlah_rusak: new Prisma.Decimal(item.jumlah_rusak ?? 0),
            })),
          },
        },
        include: {
          produk: true,
          material: true,
          keluar: {
            select: { jumlah: true },
          },
        },
      });
    }, { isolationLevel: 'Serializable' }));

    return this.enrichBatch(created);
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
            },
          });

          if (!existing || existing.deleted_at) {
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

          if (
            (input.jumlah_reject ?? existing.jumlah_reject) >
            nextJumlahDiproduksi
          ) {
            throw new BadRequestException(
              'Jumlah reject tidak boleh melebihi jumlah diproduksi.',
            );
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
                orderBy: { tanggal: 'desc' },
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
                id_bahan_masuk: input.id_bahan_masuk ?? null,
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
                orderBy: { tanggal: 'desc' },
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

  // Barang yang sudah dihapus dari master bisa masih punya sisa stok
  private async cekMasterMaterial(
    tx: Prisma.TransactionClient,
    jenis: CreateBatchInput['material'][number]['jenis'],
    kode: string,
  ) {
    const master =
      jenis === 'bahan'
        ? await tx.masterBahan.findUnique({ where: { kode_bahan: kode } })
        : jenis === 'kemasan'
          ? await tx.masterKemasan.findUnique({
              where: { kode_kemasan: kode },
            })
          : jenis === 'label'
            ? await tx.masterLabel.findUnique({ where: { kode_label: kode } })
            : await tx.masterPerlengkapan.findUnique({
                where: { kode_perlengkapan: kode },
              });
    if (!master || master.deleted_at) {
      throw new BadRequestException(
        `${jenis === 'bahan' ? 'Bahan baku' : `Material ${jenis}`} ${kode} tidak ditemukan atau sudah dihapus.`,
      );
    }
  }

  // R-01 & D-09: validasi saldo material & saldo aktual per lot bahan baku dalam satu snapshot transaksi
  private async cekStokMaterial(
    tx: Prisma.TransactionClient,
    material: CreateBatchInput['material'],
  ) {
    // Agregasi per material & per lot agar beberapa baris dengan material/lot sama tetap divalidasi totalnya.
    const dibutuhkan = new Map<
      string,
      {
        jenis: 'bahan' | 'kemasan' | 'label' | 'perlengkapan';
        kode: string;
        jumlah: number;
        lots: Map<number, number>;
      }
    >();
    for (const m of material) {
      if (m.id_bahan_masuk != null && m.jenis !== 'bahan') {
        throw new BadRequestException(
          `Lot bahan tidak sesuai untuk ${m.kode_material}.`,
        );
      }
      const kunci = `${m.jenis}:${m.kode_material}`;
      const jumlah = roundStock(m.jumlah_terpakai + (m.jumlah_rusak ?? 0));
      const existing = dibutuhkan.get(kunci) ?? {
        jenis: m.jenis,
        kode: m.kode_material,
        jumlah: 0,
        lots: new Map<number, number>(),
      };
      existing.jumlah = roundStock(existing.jumlah + jumlah);
      if (m.jenis === 'bahan' && m.id_bahan_masuk != null) {
        const prevLot = existing.lots.get(m.id_bahan_masuk) ?? 0;
        existing.lots.set(m.id_bahan_masuk, roundStock(prevLot + jumlah));
      }
      dibutuhkan.set(kunci, existing);
    }

    const todayIso = this.todayJakartaIso();

    for (const { jenis, kode, jumlah, lots } of dibutuhkan.values()) {
      await this.cekMasterMaterial(tx, jenis, kode);

      if (jenis === 'bahan') {
        await this.cekStokDanLotBahan(tx, kode, jumlah, lots, todayIso);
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
          `Stok ${jenis} ${kode} tidak cukup. ` +
            `Dibutuhkan ${jumlah}, sisa ${sisa}.`,
        );
      }
    }
  }

  private async cekStokDanLotBahan(
    tx: Prisma.TransactionClient,
    kode: string,
    jumlahTotal: number,
    requestedLots: Map<number, number>,
    todayIso: string,
  ) {
    const [lotMasuk, pemakaianRows, penyesuaianRows] = await Promise.all([
      tx.bahanMasuk.findMany({
        where: { kode_bahan: kode, deleted_at: null },
      }),
      tx.pemakaianMaterialBatch.findMany({
        where: { jenis: 'bahan', kode_material: kode, deleted_at: null },
        include: { batch: { select: { tanggal_produksi: true } } },
      }),
      tx.penyesuaianStok.findMany({
        where: { jenis_item: 'bahan', kode_item: kode, deleted_at: null },
      }),
    ]);

    const normalizedLots = lotMasuk.map((lot) => ({
      id: lot.id,
      kode_bahan: lot.kode_bahan,
      no_lot: lot.no_lot,
      tanggal: lot.tanggal.toISOString().slice(0, 10),
      jumlah: Number(lot.jumlah),
      tgl_kedaluwarsa: lot.tgl_kedaluwarsa
        ? lot.tgl_kedaluwarsa.toISOString().slice(0, 10)
        : null,
    }));

    const lotById = new Map(normalizedLots.map((lot) => [lot.id, lot]));

    // Hitung total keluar langsung per id_bahan_masuk dari histori transaksi aktual (tanpa tebakan FEFO).
    const directUsedByLot = new Map<number, number>();
    const pemakaianForFefo = pemakaianRows.map((p) => {
      const totalPakai = roundStock(
        Number(p.jumlah_terpakai) + Number(p.jumlah_rusak),
      );
      if (p.id_bahan_masuk != null) {
        directUsedByLot.set(
          p.id_bahan_masuk,
          roundStock((directUsedByLot.get(p.id_bahan_masuk) ?? 0) + totalPakai),
        );
      }
      return {
        tanggal: p.batch?.tanggal_produksi
          ? p.batch.tanggal_produksi.toISOString().slice(0, 10)
          : todayIso,
        jumlah: totalPakai,
        idLot: p.id_bahan_masuk,
      };
    });

    const penyesuaianForFefo = penyesuaianRows.map((s) => ({
      tanggal: s.tanggal.toISOString().slice(0, 10),
      selisih: Number(s.selisih),
      alasan: s.alasan,
    }));

    const sisaLotEfektif = hitungSisaLot(
      normalizedLots,
      pemakaianForFefo,
      penyesuaianForFefo,
    );

    const totalMasuk = roundStock(
      normalizedLots.reduce((sum, lot) => sum + lot.jumlah, 0),
    );
    const totalTerpakai = roundStock(
      pemakaianRows.reduce((sum, p) => sum + Number(p.jumlah_terpakai), 0),
    );
    const totalRusak = roundStock(
      pemakaianRows.reduce((sum, p) => sum + Number(p.jumlah_rusak), 0),
    );
    const totalPenyesuaian = roundStock(
      penyesuaianRows.reduce((sum, s) => sum + Number(s.selisih), 0),
    );
    const sisa = calculateStockBalance({
      totalMasuk,
      totalTerpakai,
      totalRusak,
      totalPenyesuaian,
    });

    // Validasi setiap lot eksplisit berdasarkan saldo aktual lot tersebut.
    for (const [idLot, jumlahLot] of requestedLots.entries()) {
      const lot = lotById.get(idLot);
      if (!lot || lot.kode_bahan !== kode) {
        throw new BadRequestException(
          `Lot bahan tidak sesuai untuk ${kode}.`,
        );
      }
      const labelLot = lot.no_lot ?? `#${lot.id}`;
      if (
        lot.tgl_kedaluwarsa &&
        calculateDaysRemaining(lot.tgl_kedaluwarsa, todayIso) <= 0
      ) {
        throw new BadRequestException(
          `Lot bahan ${kode} (${labelLot}) sudah kedaluwarsa (${lot.tgl_kedaluwarsa}) dan tidak boleh digunakan untuk produksi.`,
        );
      }

      const saldoLangsung = hitungSaldoLangsungLot(
        lot.jumlah,
        directUsedByLot.get(lot.id) ?? 0,
      );
      const saldoEfektif = sisaLotEfektif.get(lot.id) ?? lot.jumlah;
      // Tidak boleh melebihi saldo fisik lot maupun sisa efektif setelah transaksi tanpa lot/penyesuaian.
      const saldoTersedia = roundStock(Math.min(saldoLangsung, saldoEfektif));

      if (saldoTersedia <= 0) {
        throw new BadRequestException(
          `Stok lot bahan ${kode} (${labelLot}) habis (sisa 0) dan tidak dapat digunakan.`,
        );
      }
      if (jumlahLot > saldoTersedia) {
        throw new BadRequestException(
          `Stok lot bahan ${kode} (${labelLot}) tidak cukup. Dibutuhkan ${jumlahLot}, tersedia ${saldoTersedia}.`,
        );
      }
    }

    let stokKedaluwarsa = 0;
    for (const lot of normalizedLots) {
      if (!lot.tgl_kedaluwarsa) continue;
      const perkiraanSisa = sisaLotEfektif.get(lot.id) ?? 0;
      if (
        perkiraanSisa > 0 &&
        calculateDaysRemaining(lot.tgl_kedaluwarsa, todayIso) <= 0
      ) {
        stokKedaluwarsa = roundStock(stokKedaluwarsa + perkiraanSisa);
      }
    }

    const stokLayakPakai = Math.max(0, roundStock(sisa - stokKedaluwarsa));
    if (stokKedaluwarsa > 0 && jumlahTotal > stokLayakPakai) {
      if (stokLayakPakai <= 0) {
        throw new BadRequestException(
          `Bahan baku ${kode} sudah kedaluwarsa (${stokKedaluwarsa}) dan tidak memiliki stok layak pakai. Pisahkan atau musnahkan stok kedaluwarsa lalu tambah stok baru terlebih dahulu.`,
        );
      }
      throw new BadRequestException(
        `Stok layak pakai bahan baku ${kode} tidak cukup. Dibutuhkan ${jumlahTotal}, layak pakai ${stokLayakPakai} (${stokKedaluwarsa} sudah kedaluwarsa dan tidak boleh dipakai).`,
      );
    }

    if (jumlahTotal > sisa) {
      throw new BadRequestException(
        `Stok bahan baku ${kode} tidak cukup. ` +
          `Dibutuhkan ${jumlahTotal}, sisa ${sisa}.`,
      );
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
    const lastNumber = existing.reduce((max, row) => {
      const suffix = Number(row.kode_batch.slice(prefix.length));
      return Number.isInteger(suffix) && suffix > max ? suffix : max;
    }, 0);
    return formatKodeBatch(tanggalProduksi, lastNumber + 1);
  }
}