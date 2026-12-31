import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { gramDariNama } from '@cookies/shared';
import { DemoStore } from '../common/demo-store';
import { calculateBatchStatus, sortBatchesFefo, validateNonNegativeStock } from '../common/stock-rules';
import { PrismaService } from '../prisma/prisma.service';
import { ulangiJikaBentrok } from '../common/ulangi-jika-bentrok';
import { hariIniWib } from '../common/tanggal';

export const TUJUAN = ['penjualan', 'sampel', 'hibah', 'rusak'] as const;
export interface CreateOutflowDto {
  tanggal: string;
  kode_batch: string;
  jumlah: number;
  tujuan: string;
  keterangan?: string;
  id_hasil_kemasan?: number | null;
}
const day = (d: Date | string) => (typeof d === 'string' ? d : d.toISOString()).slice(0, 10);

@Injectable()
export class OutflowsService {
  constructor(private readonly prisma: PrismaService, private readonly demo: DemoStore) {}

  /** D-05 dan R-08: batch dengan sisa, expired terdekat paling atas. */
  async listBatches(referenceDate: string = hariIniWib()) {
    const rows: {
      kode_batch: string;
      nama_produk: string;
      jumlah_diproduksi: number;
      tanggal_expired: string;
      keluar: number;
      hasil_kemasan: {
        id: number;
        kode_produk: string;
        nama_produk: string;
        kode_kemasan: string | null;
        jumlah_kemasan: number;
        jumlah_keluar: number;
        sisa: number;
      }[];
    }[] = this.prisma.useDemoMode
      ? this.demo.batches.map((b) => ({
          ...b,
          keluar: this.demo.produkKeluar.filter((k) => k.kode_batch === b.kode_batch).reduce((a, k) => a + k.jumlah, 0),
          hasil_kemasan: [],
        }))
      : (
          await this.prisma.batchProduksi.findMany({
            where: { deleted_at: null },
            include: {
              produk: true,
              keluar: { where: { deleted_at: null } },
              hasil_kemasan: {
                where: { deleted_at: null },
                include: {
                  produk: true,
                  keluar: { where: { deleted_at: null }, select: { jumlah: true } },
                },
                orderBy: { id: 'asc' },
              },
            },
          })
        ).map((b) => ({
          kode_batch: b.kode_batch,
          nama_produk: b.produk.nama_produk,
          jumlah_diproduksi: b.jumlah_diproduksi,
          tanggal_expired: day(b.tanggal_expired),
          keluar: b.keluar.reduce((a, k) => a + k.jumlah, 0),
          hasil_kemasan: (b.hasil_kemasan ?? [])
            .map((h) => {
              const jumlah_keluar = (h.keluar ?? []).reduce((a, k) => a + k.jumlah, 0);
              return {
                id: h.id,
                kode_produk: h.kode_produk,
                nama_produk: h.produk?.nama_produk ?? h.kode_produk,
                kode_kemasan: h.kode_kemasan ?? null,
                jumlah_kemasan: h.jumlah_kemasan,
                jumlah_keluar,
                sisa: Math.max(0, h.jumlah_kemasan - jumlah_keluar),
              };
            })
            .sort((a, b) => {
              const ga = gramDariNama(a.nama_produk) ?? Number.MAX_SAFE_INTEGER;
              const gb = gramDariNama(b.nama_produk) ?? Number.MAX_SAFE_INTEGER;
              if (ga !== gb) return ga - gb;
              const nameCmp = a.nama_produk.localeCompare(b.nama_produk, 'id');
              if (nameCmp !== 0) return nameCmp;
              return a.id - b.id;
            }),
        }));
    return sortBatchesFefo(
      rows.map((b) => {
        const sisa = b.jumlah_diproduksi - b.keluar;
        const { status, sisaHari } = calculateBatchStatus(sisa, b.tanggal_expired, 10, referenceDate);
        return {
          kode_batch: b.kode_batch,
          nama_produk: b.nama_produk,
          jumlah_diproduksi: b.jumlah_diproduksi,
          jumlah_keluar: b.keluar,
          sisa,
          tanggal_expired: day(b.tanggal_expired),
          sisa_hari: sisaHari,
          status,
          hasil_kemasan: b.hasil_kemasan,
        };
      }),
    );
  }

  async list(q: { kode_batch?: string; tujuan?: string }) {
    const rows = this.prisma.useDemoMode
      ? this.demo.produkKeluar.map((k) => ({
          ...k,
          id_hasil_kemasan: null as number | null,
          nama_varian: null as string | null,
        }))
      : (
          await this.prisma.produkKeluar.findMany({
            where: { deleted_at: null },
            include: {
              hasilKemasan: {
                include: { produk: true },
              },
            },
            orderBy: { id: 'desc' },
          })
        ).map((k) => ({
          ...k,
          tanggal: day(k.tanggal),
          id_hasil_kemasan: k.id_hasil_kemasan ?? null,
          nama_varian: k.hasilKemasan?.produk?.nama_produk ?? null,
        }));
    return rows
      .filter((k) => (!q.kode_batch || k.kode_batch === q.kode_batch) && (!q.tujuan || k.tujuan === q.tujuan))
      .sort((a, b) => b.id - a.id);
  }

  async create(dto: CreateOutflowDto, penggunaId: number) {
    const jumlah = Number(dto.jumlah);
    const t = new Date(dto.tanggal);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dto.tanggal ?? '') || Number.isNaN(t.getTime()) || day(t) !== dto.tanggal) throw new BadRequestException('Tanggal wajib diisi dengan benar.');
    if (!Number.isInteger(jumlah) || jumlah <= 0) throw new BadRequestException('Jumlah harus bilangan bulat lebih dari 0.');
    if (!(TUJUAN as readonly string[]).includes(dto.tujuan)) throw new BadRequestException('Tujuan harus penjualan, sampel, hibah, atau rusak.');
    const keterangan = dto.keterangan?.trim() || null;

    if (this.prisma.useDemoMode) {
      const batch = this.demo.batches.find((b) => b.kode_batch === dto.kode_batch);
      if (!batch) throw new NotFoundException('Batch tidak ditemukan.');
      if (dto.tanggal < batch.tanggal_produksi) throw new BadRequestException(`Tanggal tidak boleh sebelum produksi (${batch.tanggal_produksi}).`);
      const tanggalExpired = day(batch.tanggal_expired);
      if (dto.tanggal >= tanggalExpired && dto.tujuan !== 'rusak') {
        throw new BadRequestException(
          `Batch ${batch.kode_batch} sudah kedaluwarsa (${tanggalExpired}) dan hanya boleh dikeluarkan dengan tujuan rusak (pemusnahan).`,
        );
      }
      const sisa = batch.jumlah_diproduksi - this.demo.produkKeluar.filter((k) => k.kode_batch === batch.kode_batch).reduce((a, k) => a + k.jumlah, 0);
      const cek = validateNonNegativeStock(sisa, -jumlah);
      if (!cek.valid) throw new BadRequestException(`Jumlah melebihi sisa batch (${sisa} pcs).`);
      const row = { id: this.demo.nextKeluarId++, tanggal: dto.tanggal, kode_batch: batch.kode_batch, jumlah, tujuan: dto.tujuan, keterangan, dicatat_oleh: penggunaId };
      this.demo.produkKeluar.push(row);
      batch.jumlah_keluar += jumlah;
      return row;
    }

    // Cek sisa dan simpan dalam satu transaksi serializable agar dua input bersamaan tidak membuat stok negatif.
    return ulangiJikaBentrok(() => this.prisma.$transaction(
      async (tx) => {
        const batch = await tx.batchProduksi.findUnique({
          where: { kode_batch: dto.kode_batch },
          include: {
            keluar: { where: { deleted_at: null } },
            hasil_kemasan: {
              where: { deleted_at: null },
              include: {
                produk: true,
                keluar: { where: { deleted_at: null } },
              },
              orderBy: { id: 'asc' },
            },
          },
        });
        if (!batch || batch.deleted_at) throw new NotFoundException('Batch tidak ditemukan.');
        if (dto.tanggal < day(batch.tanggal_produksi)) throw new BadRequestException(`Tanggal tidak boleh sebelum produksi (${day(batch.tanggal_produksi)}).`);
        const tanggalExpired = day(batch.tanggal_expired);
        if (dto.tanggal >= tanggalExpired && dto.tujuan !== 'rusak') {
          throw new BadRequestException(
            `Batch ${batch.kode_batch} sudah kedaluwarsa (${tanggalExpired}) dan hanya boleh dikeluarkan dengan tujuan rusak (pemusnahan).`,
          );
        }
        const sisa = batch.jumlah_diproduksi - batch.keluar.reduce((a, k) => a + k.jumlah, 0);
        if (jumlah > sisa) throw new BadRequestException(`Jumlah melebihi sisa batch (${sisa} pcs).`);

        const variants = batch.hasil_kemasan ?? [];
        let idHasilKemasan: number | null = null;

        if (variants.length > 0) {
          if (dto.id_hasil_kemasan != null) {
            const varian = variants.find((v) => v.id === Number(dto.id_hasil_kemasan));
            if (!varian) {
              throw new BadRequestException('Varian kemasan tidak ditemukan pada batch ini.');
            }
            const sisaVarian =
              varian.jumlah_kemasan -
              (varian.keluar ?? []).reduce((a, k) => a + k.jumlah, 0);
            if (jumlah > sisaVarian) {
              throw new BadRequestException(
                `Jumlah melebihi sisa varian ${varian.produk?.nama_produk ?? varian.kode_produk} (${sisaVarian} kemasan).`,
              );
            }
            idHasilKemasan = varian.id;
          } else if (variants.length === 1) {
            const varian = variants[0];
            const sisaVarian =
              varian.jumlah_kemasan -
              (varian.keluar ?? []).reduce((a, k) => a + k.jumlah, 0);
            if (jumlah > sisaVarian) {
              throw new BadRequestException(
                `Jumlah melebihi sisa varian ${varian.produk?.nama_produk ?? varian.kode_produk} (${sisaVarian} kemasan).`,
              );
            }
            idHasilKemasan = varian.id;
          } else if (dto.tujuan === 'rusak' && jumlah === sisa) {
            const createdRows: Awaited<ReturnType<typeof tx.produkKeluar.create>>[] = [];
            for (const varian of variants) {
              const sisaVarian =
                varian.jumlah_kemasan -
                (varian.keluar ?? []).reduce((a, k) => a + k.jumlah, 0);
              if (sisaVarian <= 0) continue;
              const created = await tx.produkKeluar.create({
                data: {
                  tanggal: new Date(dto.tanggal),
                  kode_batch: batch.kode_batch,
                  jumlah: sisaVarian,
                  tujuan: dto.tujuan,
                  keterangan,
                  dicatat_oleh: penggunaId,
                  id_hasil_kemasan: varian.id,
                },
              });
              createdRows.push(created);
              await tx.logAktivitas.create({
                data: {
                  pengguna: penggunaId,
                  aksi: 'produk_keluar.create',
                  data_baru: { ...created, tanggal: dto.tanggal },
                },
              });
            }
            await tx.batchProduksi.update({
              where: { kode_batch: batch.kode_batch },
              data: { status: 'Habis' },
            });
            return { ...createdRows[0], tanggal: dto.tanggal };
          } else {
            throw new BadRequestException(
              'Pilih varian kemasan yang ingin dikeluarkan untuk batch ini.',
            );
          }
        }

        const row = await tx.produkKeluar.create({
          data: {
            tanggal: new Date(dto.tanggal),
            kode_batch: batch.kode_batch,
            jumlah,
            tujuan: dto.tujuan,
            keterangan,
            dicatat_oleh: penggunaId,
            id_hasil_kemasan: idHasilKemasan,
          },
        });
        const nextStatus = calculateBatchStatus(
          sisa - jumlah,
          batch.tanggal_expired,
          10,
          hariIniWib(),
        ).status;
        if (nextStatus !== batch.status) {
          await tx.batchProduksi.update({
            where: { kode_batch: batch.kode_batch },
            data: { status: nextStatus },
          });
        }
        await tx.logAktivitas.create({ data: { pengguna: penggunaId, aksi: 'produk_keluar.create', data_baru: { ...row, tanggal: dto.tanggal } } });
        return { ...row, tanggal: dto.tanggal };
      },
      { isolationLevel: 'Serializable' },
    ));
  }
}
