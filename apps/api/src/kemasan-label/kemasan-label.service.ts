import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JenisMaterial, Prisma } from '@prisma/client';
import type { AuthUser } from '@cookies/shared';
import { ulangiJikaBentrok } from '../common/ulangi-jika-bentrok';
import { PrismaService } from '../prisma/prisma.service';
import { getStockStatus } from '../common/stock-rules';
import { hariIniWib } from '../common/tanggal';

export type UserRole = 'ADMIN' | 'PENGURUS' | 'OPERATOR' | 'PEMBINA';
export type ItemType = 'kemasan' | 'label';

export interface CreateMasterKemasanDto {
  kode_kemasan: string;
  nama_ukuran: string;
  satuan?: string;
  stok_minimum: number;
}

export interface CreateMasterLabelDto {
  kode_label: string;
  nama_varian: string;
  ukuran: string;
  stok_minimum: number;
}

export interface CreateReceiptDto {
  jenis: ItemType;
  kode: string;
  tanggal?: string;
  jumlah: number;
  catatan?: string;
  dicatat_oleh?: number;
}

export interface CreateAdjustmentDto {
  jenis: ItemType;
  kode: string;
  tanggal?: string;
  selisih: number;
  alasan: string;
  dicatat_oleh?: number;
}

export interface UpdateMasterDto {
  nama: string;
  ukuran?: string;
  stok_minimum: number;
}

@Injectable()
export class KemasanLabelService {
  constructor(private readonly prisma: PrismaService) {}

  private assertRole(role: UserRole, allowed: UserRole[]) {
    if (!allowed.includes(role)) {
      throw new ForbiddenException(`Peran ${role} tidak memiliki akses untuk aksi ini.`);
    }
  }

  async getStockSummary(db: Prisma.TransactionClient = this.prisma, denganLog = true) {
    const [kemasanList, labelList, pemakaianList, penyesuaianList, logs] = await Promise.all([
      db.masterKemasan.findMany({
        where: { deleted_at: null },
        include: { masuk: { where: { deleted_at: null } } },
      }),
      db.masterLabel.findMany({
        where: { deleted_at: null },
        include: { masuk: { where: { deleted_at: null } } },
      }),
      db.pemakaianMaterialBatch.findMany({
        where: { jenis: { in: ['kemasan', 'label'] }, deleted_at: null },
        include: { batch: true },
      }),
      db.penyesuaianStok.findMany({
        where: { jenis_item: { in: ['kemasan', 'label'] }, deleted_at: null },
      }),
      db.logAktivitas.findMany({
          where: { OR: [{ aksi: { endsWith: 'KEMASAN' } }, { aksi: { endsWith: 'LABEL' } }] },
          take: denganLog ? undefined : 0, // 0 = tidak perlu log
}),
    ]);

    // Kapan stok satu barang terakhir berubah (null kalau belum pernah)
    const terakhirDiubah = (jenis: string, kode: string, tanggalMasuk: Date[]) => {
      const semua = [
        ...tanggalMasuk,
        ...penyesuaianList
          .filter((a) => a.jenis_item === jenis && a.kode_item === kode)
          .map((a) => a.tanggal),
        ...pemakaianList
          .filter((p) => p.jenis === jenis && p.kode_material === kode)
          .map((p) => p.batch.tanggal_produksi),
        ...logs
          .filter(
            (l) =>
              l.aksi.endsWith(jenis.toUpperCase()) &&
              (l.data_baru as { kode?: string } | null)?.kode === kode,
          )
          .map((l) => l.waktu),
      ];
      return semua.length ? new Date(Math.max(...semua.map((t) => t.getTime()))) : null;
    };

    const kemasanItems = kemasanList.map((k) => {
      const totalMasuk = k.masuk.reduce((sum, m) => sum + Number(m.jumlah), 0);
      const terpakai = pemakaianList
        .filter((p) => p.jenis === 'kemasan' && p.kode_material === k.kode_kemasan)
        .reduce((sum, p) => sum + Number(p.jumlah_terpakai), 0);
      const rusak = pemakaianList
        .filter((p) => p.jenis === 'kemasan' && p.kode_material === k.kode_kemasan)
        .reduce((sum, p) => sum + Number(p.jumlah_rusak), 0);
      const penyesuaian = penyesuaianList
        .filter((a) => a.jenis_item === 'kemasan' && a.kode_item === k.kode_kemasan)
        .reduce((sum, a) => sum + Number(a.selisih), 0);

      const sisa = totalMasuk - terpakai - rusak + penyesuaian;
      const stokMinimum = Number(k.stok_minimum);

      return {
        kode: k.kode_kemasan,
        nama: k.nama_ukuran,
        jenis: 'kemasan' as const,
        terakhir_diubah: terakhirDiubah('kemasan', k.kode_kemasan, k.masuk.map((m) => m.tanggal)),
        satuan: k.satuan,
        masuk: totalMasuk,
        terpakai,
        rusak,
        penyesuaian,
        sisa,
        stok_minimum: stokMinimum,
        status: getStockStatus(sisa, stokMinimum),
      };
    });

    const labelItems = labelList.map((l) => {
      const totalMasuk = l.masuk.reduce((sum, m) => sum + Number(m.jumlah), 0);
      const terpakai = pemakaianList
        .filter((p) => p.jenis === 'label' && p.kode_material === l.kode_label)
        .reduce((sum, p) => sum + Number(p.jumlah_terpakai), 0);
      const rusak = pemakaianList
        .filter((p) => p.jenis === 'label' && p.kode_material === l.kode_label)
        .reduce((sum, p) => sum + Number(p.jumlah_rusak), 0);
      const penyesuaian = penyesuaianList
        .filter((a) => a.jenis_item === 'label' && a.kode_item === l.kode_label)
        .reduce((sum, a) => sum + Number(a.selisih), 0);

      const sisa = totalMasuk - terpakai - rusak + penyesuaian;
      const stokMinimum = Number(l.stok_minimum);

      return {
        kode: l.kode_label,
        nama: l.nama_varian,
        ukuran: l.ukuran,
        jenis: 'label' as const,
        terakhir_diubah: terakhirDiubah('label', l.kode_label, l.masuk.map((m) => m.tanggal)),
        satuan: 'pcs',
        masuk: totalMasuk,
        terpakai,
        rusak,
        penyesuaian,
        sisa,
        stok_minimum: stokMinimum,
        status: getStockStatus(sisa, stokMinimum),
      };
    });

    return [...kemasanItems, ...labelItems];
  }

  // Semua perubahan stok & edit/hapus satu barang, yang terbaru di atas
  async getHistory(jenis: 'kemasan' | 'label', kode: string) {
    const jenisUpper = jenis.toUpperCase();
    const [masuk, koreksi, pemakaian] = await Promise.all([
      jenis === 'kemasan'
        ? this.prisma.kemasanMasuk.findMany({
            where: { kode_kemasan: kode, deleted_at: null },
          })
        : this.prisma.labelMasuk.findMany({
            where: { kode_label: kode, deleted_at: null },
          }),
      this.prisma.penyesuaianStok.findMany({
        where: { jenis_item: jenis, kode_item: kode, deleted_at: null },
      }),
      this.prisma.pemakaianMaterialBatch.findMany({
        where: { jenis, kode_material: kode, deleted_at: null },
        include: { batch: true },
      }),
    ]);

    // Jam dan peran pencatat diambil dari log aktivitas (termasuk edit & soft delete)
    const logs = await this.prisma.logAktivitas.findMany({
      where: {
        aksi: {
          in: [
            `STOK_MASUK_${jenisUpper}`,
            `PENYESUAIAN_STOK_${jenisUpper}`,
            `UBAH_MASTER_${jenisUpper}`,
            `HAPUS_MASTER_${jenisUpper}`,
            `UBAH_${jenisUpper}`, // nama aksi lama
            `HAPUS_${jenisUpper}`, // nama aksi lama
            `HAPUS_STOK_MASUK_${jenisUpper}`,
            `HAPUS_PENYESUAIAN_STOK_${jenisUpper}`,
          ],
        },
      },
    });
    const cariLog = (awalan: string, id: number) => {
      const log = logs.find(
        (l) => l.aksi.startsWith(awalan) && (l.data_baru as { id?: number } | null)?.id === id,
      );
      return {
        waktu: log?.waktu ?? null,
        oleh: (log?.data_baru as { nama?: string } | null)?.nama ?? null,
        peran: (log?.data_baru as { peran?: string } | null)?.peran ?? null,
      };
    };

    const logUbahHapus = logs
      .filter((l) => {
        if (!l.aksi.startsWith('UBAH_') && !l.aksi.startsWith('HAPUS_')) {
          return false;
        }
        const baru = l.data_baru as { kode?: string } | null;
        const lama = l.data_lama as { kode?: string } | null;
        return baru?.kode === kode || lama?.kode === kode;
      })
      .map((l) => {
        const baru = l.data_baru as { nama?: string; peran?: string; nama_barang?: string; stok_minimum?: number } | null;
        const lama = l.data_lama as { nama?: string; stok_minimum?: number; jumlah?: number; selisih?: number } | null;
        const labelAksi = l.aksi.startsWith('UBAH_')
          ? 'Edit master'
          : l.aksi.startsWith('HAPUS_STOK_MASUK_')
            ? 'Hapus stok masuk'
            : l.aksi.startsWith('HAPUS_PENYESUAIAN_')
              ? 'Hapus penyesuaian'
              : 'Hapus master';
        const ket = l.aksi.startsWith('UBAH_')
          ? `Data diperbarui${baru?.stok_minimum !== undefined ? ` (min ${baru.stok_minimum})` : ''}`
          : lama?.jumlah !== undefined
            ? `Catatan masuk ${lama.jumlah} dihapus`
            : lama?.selisih !== undefined
              ? `Catatan penyesuaian ${lama.selisih} dihapus`
              : 'Data dihapus';
        return {
          tanggal: l.waktu,
          jenis: labelAksi,
          jumlah: 0,
          keterangan: ket,
          waktu: l.waktu,
          oleh: baru?.nama ?? null,
          peran: baru?.peran ?? null,
        };
      });

    const riwayat = [
      ...masuk.map((m) => ({
        id: m.id,
        record_type: 'masuk' as const,
        tanggal: m.tanggal,
        jenis: 'Stok masuk',
        jumlah: Number(m.jumlah),
        keterangan: m.catatan ?? '',
        ...cariLog('STOK_MASUK', m.id),
      })),
      ...koreksi.map((k) => ({
        id: k.id,
        record_type: 'penyesuaian' as const,
        tanggal: k.tanggal,
        jenis: 'Hitung ulang',
        jumlah: Number(k.selisih),
        keterangan: k.alasan,
        ...cariLog('PENYESUAIAN', k.id),
      })),
      ...pemakaian.map((p) => ({
        tanggal: p.batch.tanggal_produksi,
        jenis: 'Dipakai produksi',
        jumlah: -(Number(p.jumlah_terpakai) + Number(p.jumlah_rusak)),
        keterangan: `${p.kode_batch} (rusak ${Number(p.jumlah_rusak)})`,
        waktu: null,
        oleh: null,
        peran: null,
      })),
      ...logUbahHapus,
    ];

    return riwayat.sort(
      (a, b) =>
        b.tanggal.getTime() - a.tanggal.getTime() ||
        (b.waktu?.getTime() ?? 0) - (a.waktu?.getTime() ?? 0),
    );
  }

  async getReconciliation() {
    const batches = await this.prisma.batchProduksi.findMany({
      where: { deleted_at: null },
      include: {
        produk: true,
        material: {
          where: { jenis: { in: ['kemasan', 'label'] }, deleted_at: null },
        },
        keluar: {
          where: { deleted_at: null },
          select: { jumlah: true },
        },
      },
      orderBy: { tanggal_produksi: 'desc' },
      take: 20,
    });

    return batches
      .map((b) => {
        const totalKeluar = b.keluar.reduce((sum, k) => sum + k.jumlah, 0);
        const sisaBatch = b.jumlah_diproduksi - totalKeluar;
        const kemasanTerisi = b.material
          .filter((m) => m.jenis === 'kemasan')
          .reduce((sum, m) => sum + Number(m.jumlah_terpakai), 0);
        const labelTerpakai = b.material
          .filter((m) => m.jenis === 'label')
          .reduce((sum, m) => sum + Number(m.jumlah_terpakai), 0);
        const selisih = labelTerpakai - kemasanTerisi;

        return {
          sisaBatch,
          kode_batch: b.kode_batch,
          tanggal_produksi: b.tanggal_produksi,
          produk: b.produk.nama_produk,
          kode_kemasan:
            b.material.find((m) => m.jenis === 'kemasan')?.kode_material ??
            null,
          kemasan_terisi: kemasanTerisi,
          label_terpakai: labelTerpakai,
          selisih,
          status: selisih === 0 ? 'Sesuai' : 'Perlu dicek',
        };
      })
      .filter((row) => row.sisaBatch > 0 || row.selisih !== 0)
      .map(({ sisaBatch: _sisaBatch, ...row }) => row);
  }

  async createMasterKemasan(
    role: UserRole,
    dto: CreateMasterKemasanDto,
    userId?: number,
  ) {
    this.assertRole(role, ['ADMIN']);
    if (!dto.kode_kemasan?.trim() || !dto.nama_ukuran?.trim()) {
      throw new BadRequestException('kode_kemasan dan nama_ukuran wajib diisi.');
    }
    // Kode milik barang yang sudah dihapus tidak boleh dipakai lagi
    const semua = await this.prisma.masterKemasan.findMany({ select: { kode_kemasan: true } });
    const kode = this.kodeBaru('KMS', dto.kode_kemasan.trim().toUpperCase(), semua.map((b) => b.kode_kemasan));

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.masterKemasan.create({
        data: {
          kode_kemasan: kode,
          nama_ukuran: dto.nama_ukuran.trim(),
          satuan: dto.satuan?.trim() || 'pcs',
          stok_minimum: Math.max(0, Number(dto.stok_minimum) || 0),
        },
      });
      if (userId !== undefined) {
        await tx.logAktivitas.create({
          data: {
            pengguna: userId,
            aksi: 'TAMBAH_MASTER_KEMASAN',
            data_baru: {
              kode: created.kode_kemasan,
              nama: created.nama_ukuran,
              satuan: created.satuan,
              stok_minimum: Number(created.stok_minimum),
            },
          },
        });
      }
      return created;
    });
  }

  async createMasterLabel(
    role: UserRole,
    dto: CreateMasterLabelDto,
    userId?: number,
  ) {
    this.assertRole(role, ['ADMIN']);
    if (!dto.kode_label?.trim() || !dto.nama_varian?.trim()) {
      throw new BadRequestException('kode_label dan nama_varian wajib diisi.');
    }
    // Kode milik barang yang sudah dihapus tidak boleh dipakai lagi
    const semua = await this.prisma.masterLabel.findMany({ select: { kode_label: true } });
    const kode = this.kodeBaru('LBL', dto.kode_label.trim().toUpperCase(), semua.map((b) => b.kode_label));

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.masterLabel.create({
        data: {
          kode_label: kode,
          nama_varian: dto.nama_varian.trim(),
          ukuran: dto.ukuran?.trim() || '-',
          stok_minimum: Math.max(0, Number(dto.stok_minimum) || 0),
        },
      });
      if (userId !== undefined) {
        await tx.logAktivitas.create({
          data: {
            pengguna: userId,
            aksi: 'TAMBAH_MASTER_LABEL',
            data_baru: {
              kode: created.kode_label,
              nama: created.nama_varian,
              ukuran: created.ukuran,
              stok_minimum: Number(created.stok_minimum),
            },
          },
        });
      }
      return created;
    });
  }

  private kodeBaru(awalan: string, usulan: string, terpakai: string[]) {
    if (!terpakai.includes(usulan)) return usulan;
    const nomor = Math.max(0, ...terpakai.map((k) => Number(k.split('-')[1]) || 0)) + 1;
    return `${awalan}-${String(nomor).padStart(2, '0')}`;
  }

  private async cariBarang(jenis: ItemType, kode: string) {
    if (jenis !== 'kemasan' && jenis !== 'label') {
      throw new BadRequestException('Jenis harus kemasan atau label.');
    }
    const barang =
      jenis === 'kemasan'
        ? await this.prisma.masterKemasan.findUnique({ where: { kode_kemasan: kode } })
        : await this.prisma.masterLabel.findUnique({ where: { kode_label: kode } });
    if (!barang || barang.deleted_at) throw new NotFoundException(`Item ${jenis} ${kode} tidak ditemukan.`);
    return barang;
  }

  // Ubah data barang. Kode dan jumlah stok sengaja tidak bisa diubah di sini.
  async updateMaster(jenis: ItemType, kode: string, dto: UpdateMasterDto, user: AuthUser) {
    this.assertRole(user.peran, ['ADMIN']);
    await this.cariBarang(jenis, kode);
    const nama = dto.nama?.trim();
    const minimum = Number(dto.stok_minimum);
    if (!nama) throw new BadRequestException('Nama barang wajib diisi.');
    if (!Number.isInteger(minimum) || minimum < 0) {
      throw new BadRequestException('Stok minimum harus angka bulat, minimal 0.');
    }

    return this.prisma.$transaction(async (tx) => {
      if (jenis === 'kemasan') {
        await tx.masterKemasan.update({
          where: { kode_kemasan: kode },
          data: { nama_ukuran: nama, stok_minimum: minimum },
        });
      } else {
        await tx.masterLabel.update({
          where: { kode_label: kode },
          data: { nama_varian: nama, ukuran: dto.ukuran?.trim() || '-', stok_minimum: minimum },
        });
      }
      await tx.logAktivitas.create({
        data: {
          pengguna: user.id,
          aksi: `UBAH_MASTER_${jenis.toUpperCase()}`,
          data_baru: { kode, nama, stok_minimum: minimum },
        },
      });
      return { kode };
    });
  }

  // Soft delete: barang disembunyikan, riwayat stoknya tetap tersimpan
  async deleteMaster(jenis: ItemType, kode: string, user: AuthUser) {
    this.assertRole(user.peran, ['ADMIN']);
    const barang = await this.cariBarang(jenis, kode);
    const data = { deleted_at: new Date(), deleted_by: user.id };

    return this.prisma.$transaction(async (tx) => {
      if (jenis === 'kemasan') {
        await tx.masterKemasan.update({ where: { kode_kemasan: kode }, data });
      } else {
        await tx.masterLabel.update({ where: { kode_label: kode }, data });
      }
      await tx.logAktivitas.create({
        data: {
          pengguna: user.id,
          aksi: `HAPUS_MASTER_${jenis.toUpperCase()}`,
          data_lama: { kode, nama: 'nama_ukuran' in barang ? barang.nama_ukuran : barang.nama_varian },
        },
      });
      return { kode };
    });
  }

  async createReceipt(role: UserRole, dto: CreateReceiptDto, user: AuthUser) {
    this.assertRole(role, ['ADMIN', 'PENGURUS', 'OPERATOR']);
    const jumlah = Number(dto.jumlah);
    if (!Number.isInteger(jumlah) || jumlah <= 0) {
      throw new BadRequestException('Jumlah masuk harus angka bulat lebih dari 0.');
    }

    await this.cariBarang(dto.jenis, dto.kode);

    const data = {
      tanggal: dto.tanggal ? new Date(dto.tanggal) : new Date(hariIniWib()),
      jumlah,
      catatan: dto.catatan || null,
      dicatat_oleh: user.id,
    };

    // Simpan stok masuk dan catatan log (jam + peran) sekaligus
    return this.prisma.$transaction(async (tx) => {
      const masuk =
        dto.jenis === 'kemasan'
          ? await tx.kemasanMasuk.create({ data: { ...data, kode_kemasan: dto.kode } })
          : await tx.labelMasuk.create({ data: { ...data, kode_label: dto.kode } });

      await tx.logAktivitas.create({
        data: {
          pengguna: data.dicatat_oleh,
          aksi: `STOK_MASUK_${dto.jenis.toUpperCase()}`,
          data_baru: { id: masuk.id, kode: dto.kode, jumlah, peran: role, nama: user.nama },
        },
      });

      return masuk;
    });
  }

  async createAdjustment(role: UserRole, dto: CreateAdjustmentDto, user: AuthUser) {
    this.assertRole(role, ['ADMIN', 'PENGURUS']);
    const selisih = Number(dto.selisih);
    if (!selisih || !Number.isInteger(selisih)) {
      throw new BadRequestException('Selisih opname harus angka bulat selain 0.');
    }
    if (!dto.alasan?.trim()) {
      throw new BadRequestException('Alasan penyesuaian wajib diisi (Aturan R-10).');
    }

    const tanggal = dto.tanggal ? new Date(dto.tanggal) : new Date(hariIniWib());
    const dicatatOleh = user.id;

    return ulangiJikaBentrok(() => this.prisma.$transaction(
      async (tx) => {
        const summary = await this.getStockSummary(tx, false);
        const current = summary.find(
          (item) => item.jenis === dto.jenis && item.kode === dto.kode,
        );
        if (!current) {
          throw new NotFoundException(`Item ${dto.jenis} ${dto.kode} tidak ditemukan.`);
        }
        if (current.sisa + selisih < 0) {
          throw new BadRequestException('Ditolak (R-02): Sisa stok tidak boleh negatif.');
        }

        const adj = await tx.penyesuaianStok.create({
        data: {
          tanggal,
          jenis_item: dto.jenis,
          kode_item: dto.kode,
          selisih,
          alasan: dto.alasan.trim(),
          dicatat_oleh: dicatatOleh,
        },
      });

      await tx.logAktivitas.create({
        data: {
          pengguna: dicatatOleh,
          aksi: `PENYESUAIAN_STOK_${dto.jenis.toUpperCase()}`,
          data_lama: { kode: dto.kode, sisa: current.sisa },
          data_baru: {
            id: adj.id,
            peran: role,
            nama: user.nama,
            kode: dto.kode,
            sisa: current.sisa + selisih,
            alasan: dto.alasan.trim(),
          },
        },
      });

      return adj;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    ));
  }

  async deleteReceipt(
    role: UserRole,
    jenis: ItemType,
    id: number,
    user: AuthUser,
  ) {
    this.assertRole(role, ['ADMIN', 'PENGURUS']);
    if (!Number.isInteger(id) || id < 1) {
      throw new BadRequestException('ID barang masuk tidak valid.');
    }

    return this.prisma.$transaction(
      async (tx) => {
        const existing =
          jenis === 'kemasan'
            ? await tx.kemasanMasuk.findUnique({ where: { id } })
            : await tx.labelMasuk.findUnique({ where: { id } });
        if (!existing || existing.deleted_at) {
          throw new NotFoundException(`Catatan stok masuk #${id} tidak ditemukan.`);
        }
        const kode =
          jenis === 'kemasan'
            ? (existing as { kode_kemasan: string }).kode_kemasan
            : (existing as { kode_label: string }).kode_label;

        const [masuk, pemakaian, penyesuaian] = await Promise.all([
          jenis === 'kemasan'
            ? tx.kemasanMasuk.aggregate({
                where: { kode_kemasan: kode, deleted_at: null },
                _sum: { jumlah: true },
              })
            : tx.labelMasuk.aggregate({
                where: { kode_label: kode, deleted_at: null },
                _sum: { jumlah: true },
              }),
          tx.pemakaianMaterialBatch.aggregate({
            where: {
              jenis: jenis as JenisMaterial,
              kode_material: kode,
              deleted_at: null,
            },
            _sum: { jumlah_terpakai: true, jumlah_rusak: true },
          }),
          tx.penyesuaianStok.aggregate({
            where: {
              jenis_item: jenis as JenisMaterial,
              kode_item: kode,
              deleted_at: null,
            },
            _sum: { selisih: true },
          }),
        ]);
        const sisa =
          Number(masuk._sum.jumlah ?? 0) -
          Number(existing.jumlah) -
          Number(pemakaian._sum.jumlah_terpakai ?? 0) -
          Number(pemakaian._sum.jumlah_rusak ?? 0) +
          Number(penyesuaian._sum.selisih ?? 0);
        if (sisa < 0) {
          throw new ConflictException(
            `Catatan stok masuk #${id} tidak dapat dihapus karena akan membuat stok ${kode} menjadi minus.`,
          );
        }

        const deletedAt = new Date();
        if (jenis === 'kemasan') {
          await tx.kemasanMasuk.update({
            where: { id },
            data: { deleted_at: deletedAt, deleted_by: user.id },
          });
        } else {
          await tx.labelMasuk.update({
            where: { id },
            data: { deleted_at: deletedAt, deleted_by: user.id },
          });
        }
        await tx.logAktivitas.create({
          data: {
            pengguna: user.id,
            aksi: `HAPUS_STOK_MASUK_${jenis.toUpperCase()}`,
            data_lama: { id, kode, jumlah: Number(existing.jumlah) },
            data_baru: {
              id,
              kode,
              nama: user.nama,
              peran: role,
              deleted_at: deletedAt.toISOString(),
              deleted_by: user.id,
            },
          },
        });
        return { id, deleted: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async deleteAdjustment(
    role: UserRole,
    jenis: ItemType,
    id: number,
    user: AuthUser,
  ) {
    this.assertRole(role, ['ADMIN', 'PENGURUS']);
    if (!Number.isInteger(id) || id < 1) {
      throw new BadRequestException('ID penyesuaian stok tidak valid.');
    }

    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.penyesuaianStok.findFirst({
          where: { id, jenis_item: jenis as JenisMaterial, deleted_at: null },
        });
        if (!existing || existing.deleted_at) {
          throw new NotFoundException(`Penyesuaian stok #${id} tidak ditemukan.`);
        }
        const [masuk, pemakaian, penyesuaian] = await Promise.all([
          jenis === 'kemasan'
            ? tx.kemasanMasuk.aggregate({
                where: { kode_kemasan: existing.kode_item, deleted_at: null },
                _sum: { jumlah: true },
              })
            : tx.labelMasuk.aggregate({
                where: { kode_label: existing.kode_item, deleted_at: null },
                _sum: { jumlah: true },
              }),
          tx.pemakaianMaterialBatch.aggregate({
            where: {
              jenis: jenis as JenisMaterial,
              kode_material: existing.kode_item,
              deleted_at: null,
            },
            _sum: { jumlah_terpakai: true, jumlah_rusak: true },
          }),
          tx.penyesuaianStok.aggregate({
            where: {
              jenis_item: jenis as JenisMaterial,
              kode_item: existing.kode_item,
              deleted_at: null,
            },
            _sum: { selisih: true },
          }),
        ]);
        const sisa =
          Number(masuk._sum.jumlah ?? 0) -
          Number(pemakaian._sum.jumlah_terpakai ?? 0) -
          Number(pemakaian._sum.jumlah_rusak ?? 0) +
          Number(penyesuaian._sum.selisih ?? 0) -
          Number(existing.selisih);
        if (sisa < 0) {
          throw new ConflictException(
            `Penyesuaian stok #${id} tidak dapat dihapus karena akan membuat stok ${existing.kode_item} menjadi minus.`,
          );
        }

        const deletedAt = new Date();
        await tx.penyesuaianStok.update({
          where: { id },
          data: { deleted_at: deletedAt, deleted_by: user.id },
        });
        await tx.logAktivitas.create({
          data: {
            pengguna: user.id,
            aksi: `HAPUS_PENYESUAIAN_STOK_${jenis.toUpperCase()}`,
            data_lama: {
              id,
              kode: existing.kode_item,
              selisih: Number(existing.selisih),
              alasan: existing.alasan,
            },
            data_baru: {
              id,
              kode: existing.kode_item,
              nama: user.nama,
              peran: role,
              deleted_at: deletedAt.toISOString(),
              deleted_by: user.id,
            },
          },
        });
        return { id, deleted: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
}