import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JenisMaterial, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DemoStore } from '../common/demo-store';
import {
  calculateStockBalance,
  getStockStatus,
  StockStatus,
  validateNonNegativeStock,
} from '../common/stock-rules';

const DECIMAL_ALLOWED_UNITS = new Set([
  'kg',
  'kilogram',
  'g',
  'gr',
  'gram',
  'mg',
  'liter',
  'l',
  'ltr',
  'ml',
  'meter',
  'm',
  'cm',
  'mm',
]);

// O(1) unit check: countable units (pcs, pasang, etc.) require whole numbers, while measurement units allow decimals
export function allowsDecimalForUnit(satuan: string): boolean {
  return DECIMAL_ALLOWED_UNITS.has(satuan.trim().toLowerCase());
}

function assertValidQuantityForUnit(
  value: number,
  satuan: string,
  fieldLabel: string,
): void {
  if (!allowsDecimalForUnit(satuan) && !Number.isInteger(value)) {
    throw new BadRequestException(
      `${fieldLabel} untuk satuan ${satuan} harus berupa bilangan bulat (tidak boleh desimal).`,
    );
  }
}

export interface CreateMasterPerlengkapanDto {
  kode_perlengkapan: string;
  nama_perlengkapan: string;
  kategori: string;
  satuan: string;
  stok_minimum: number;
}

export interface UpdateMasterPerlengkapanDto {
  nama_perlengkapan?: string;
  kategori?: string;
  satuan?: string;
  stok_minimum?: number;
}

export interface CreatePerlengkapanMasukDto {
  tanggal?: string;
  kode_perlengkapan: string;
  jumlah: number;
  catatan?: string;
  dicatat_oleh?: number;
}

export interface CreatePenyesuaianPerlengkapanDto {
  tanggal?: string;
  kode_perlengkapan: string;
  selisih: number;
  alasan: string;
  dicatat_oleh?: number;
}

export interface PerlengkapanMonitoringItem {
  kode_perlengkapan: string;
  nama_perlengkapan: string;
  kategori: string;
  satuan: string;
  stok_minimum: number;
  total_masuk: number;
  total_terpakai: number;
  total_rusak: number;
  total_penyesuaian: number;
  sisa: number;
  status: StockStatus;
}

@Injectable()
export class PerlengkapanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly demo: DemoStore,
  ) {}

  /**
   * F-04 & F-05: Compute real-time monitoring list (masuk, terpakai, rusak, penyesuaian, sisa, status).
   */
  async getMonitoring(filters?: { kategori?: string; search?: string }) {
    const items = this.prisma.useDemoMode
      ? this.computeDemoMonitoring()
      : await this.computeDbMonitoring();

    const filtered = items.filter((item) => {
      if (
        filters?.kategori &&
        filters.kategori !== 'semua' &&
        item.kategori.toLowerCase() !== filters.kategori.toLowerCase()
      ) {
        return false;
      }
      if (filters?.search) {
        const q = filters.search.trim().toLowerCase();
        const match =
          item.nama_perlengkapan.toLowerCase().includes(q) ||
          item.kode_perlengkapan.toLowerCase().includes(q) ||
          item.kategori.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    const menipisCount = filtered.filter(
      (i) => i.status === 'Stok menipis',
    ).length;
    const habisCount = filtered.filter((i) => i.status === 'Habis').length;

    return {
      mode: this.prisma.useDemoMode ? 'demo' : 'database',
      summary: {
        totalJenis: filtered.length,
        stokMenipis: menipisCount,
        stokHabis: habisCount,
        stokAman: filtered.filter((i) => i.status === 'Aman').length,
      },
      items: filtered,
    };
  }

  private computeDemoMonitoring(): PerlengkapanMonitoringItem[] {
    return this.demo.masterPerlengkapan.map((master) => {
      const totalMasuk = this.demo.perlengkapanMasuk
        .filter((m) => m.kode_perlengkapan === master.kode_perlengkapan)
        .reduce((acc, row) => acc + row.jumlah, 0);

      const pemakaian = this.demo.pemakaianMaterial.filter(
        (p) =>
          p.jenis === 'perlengkapan' &&
          p.kode_material === master.kode_perlengkapan,
      );
      const totalTerpakai = pemakaian.reduce(
        (acc, r) => acc + r.jumlah_terpakai,
        0,
      );
      const totalRusak = pemakaian.reduce((acc, r) => acc + r.jumlah_rusak, 0);

      const totalPenyesuaian = this.demo.penyesuaianStok
        .filter(
          (a) =>
            a.jenis_item === 'perlengkapan' &&
            a.kode_item === master.kode_perlengkapan,
        )
        .reduce((acc, r) => acc + r.selisih, 0);

      const sisa = calculateStockBalance({
        totalMasuk,
        totalTerpakai,
        totalRusak,
        totalPenyesuaian,
      });

      return {
        ...master,
        total_masuk: totalMasuk,
        total_terpakai: totalTerpakai,
        total_rusak: totalRusak,
        total_penyesuaian: totalPenyesuaian,
        sisa,
        status: getStockStatus(sisa, master.stok_minimum),
      };
    });
  }

  private async computeDbMonitoring(): Promise<PerlengkapanMonitoringItem[]> {
    const [masters, masukRows, pemakaianRows, penyesuaianRows] =
      await Promise.all([
        this.prisma.masterPerlengkapan.findMany({
          orderBy: { kode_perlengkapan: 'asc' },
        }),
        this.prisma.perlengkapanMasuk.groupBy({
          by: ['kode_perlengkapan'],
          _sum: { jumlah: true },
        }),
        this.prisma.pemakaianMaterialBatch.groupBy({
          by: ['kode_material'],
          where: { jenis: JenisMaterial.perlengkapan },
          _sum: { jumlah_terpakai: true, jumlah_rusak: true },
        }),
        this.prisma.penyesuaianStok.groupBy({
          by: ['kode_item'],
          where: { jenis_item: JenisMaterial.perlengkapan },
          _sum: { selisih: true },
        }),
      ]);

    const masukMap = new Map(
      masukRows.map((r) => [r.kode_perlengkapan, Number(r._sum.jumlah ?? 0)]),
    );
    const pemakaianMap = new Map(
      pemakaianRows.map((r) => [
        r.kode_material,
        {
          terpakai: Number(r._sum.jumlah_terpakai ?? 0),
          rusak: Number(r._sum.jumlah_rusak ?? 0),
        },
      ]),
    );
    const penyesuaianMap = new Map(
      penyesuaianRows.map((r) => [r.kode_item, Number(r._sum.selisih ?? 0)]),
    );

    return masters.map((m) => {
      const totalMasuk = masukMap.get(m.kode_perlengkapan) ?? 0;
      const usage = pemakaianMap.get(m.kode_perlengkapan) ?? {
        terpakai: 0,
        rusak: 0,
      };
      const totalPenyesuaian = penyesuaianMap.get(m.kode_perlengkapan) ?? 0;
      const stokMinimum = Number(m.stok_minimum);

      const sisa = calculateStockBalance({
        totalMasuk,
        totalTerpakai: usage.terpakai,
        totalRusak: usage.rusak,
        totalPenyesuaian,
      });

      return {
        kode_perlengkapan: m.kode_perlengkapan,
        nama_perlengkapan: m.nama_perlengkapan,
        kategori: m.kategori,
        satuan: m.satuan,
        stok_minimum: stokMinimum,
        total_masuk: totalMasuk,
        total_terpakai: usage.terpakai,
        total_rusak: usage.rusak,
        total_penyesuaian: totalPenyesuaian,
        sisa,
        status: getStockStatus(sisa, stokMinimum),
      };
    });
  }

  /**
   * F-01: List Master Perlengkapan
   */
  async listMaster() {
    if (this.prisma.useDemoMode) {
      return this.demo.masterPerlengkapan;
    }
    const rows = await this.prisma.masterPerlengkapan.findMany({
      orderBy: { kode_perlengkapan: 'asc' },
    });
    return rows.map((r) => ({ ...r, stok_minimum: Number(r.stok_minimum) }));
  }

  /**
   * F-01: Create Master Perlengkapan
   */
  async createMaster(dto: CreateMasterPerlengkapanDto) {
    const kode = dto.kode_perlengkapan?.trim().toUpperCase();
    const nama = dto.nama_perlengkapan?.trim();
    const kategori = dto.kategori?.trim();
    const satuan = dto.satuan?.trim();
    const stokMin = Number(dto.stok_minimum);

    if (!kode || !nama || !kategori || !satuan) {
      throw new BadRequestException(
        'Kode, nama perlengkapan, kategori, dan satuan wajib diisi.',
      );
    }
    if (!Number.isFinite(stokMin) || stokMin < 0) {
      throw new BadRequestException('Stok minimum harus berupa angka >= 0.');
    }
    assertValidQuantityForUnit(stokMin, satuan, 'Stok minimum');

    if (this.prisma.useDemoMode) {
      if (
        this.demo.masterPerlengkapan.some((m) => m.kode_perlengkapan === kode)
      ) {
        throw new ConflictException(
          `Kode perlengkapan ${kode} sudah terdaftar.`,
        );
      }
      const created = {
        kode_perlengkapan: kode,
        nama_perlengkapan: nama,
        kategori,
        satuan,
        stok_minimum: stokMin,
      };
      this.demo.masterPerlengkapan.push(created);
      return created;
    }

    const existing = await this.prisma.masterPerlengkapan.findUnique({
      where: { kode_perlengkapan: kode },
    });
    if (existing) {
      throw new ConflictException(`Kode perlengkapan ${kode} sudah terdaftar.`);
    }

    const created = await this.prisma.masterPerlengkapan.create({
      data: {
        kode_perlengkapan: kode,
        nama_perlengkapan: nama,
        kategori,
        satuan,
        stok_minimum: stokMin,
      },
    });
    return { ...created, stok_minimum: Number(created.stok_minimum) };
  }

  /**
   * F-01: Update Master Perlengkapan
   */
  async updateMaster(kodeRaw: string, dto: UpdateMasterPerlengkapanDto) {
    const kode = kodeRaw.trim().toUpperCase();

    if (dto.stok_minimum !== undefined) {
      const n = Number(dto.stok_minimum);
      if (!Number.isFinite(n) || n < 0) {
        throw new BadRequestException('Stok minimum harus berupa angka >= 0.');
      }
    }

    if (this.prisma.useDemoMode) {
      const target = this.demo.masterPerlengkapan.find(
        (m) => m.kode_perlengkapan === kode,
      );
      if (!target) {
        throw new NotFoundException(`Perlengkapan ${kode} tidak ditemukan.`);
      }
      const nextSatuan = dto.satuan?.trim() || target.satuan;
      const nextStokMin =
        dto.stok_minimum !== undefined
          ? Number(dto.stok_minimum)
          : target.stok_minimum;
      assertValidQuantityForUnit(nextStokMin, nextSatuan, 'Stok minimum');

      if (dto.nama_perlengkapan?.trim())
        target.nama_perlengkapan = dto.nama_perlengkapan.trim();
      if (dto.kategori?.trim()) target.kategori = dto.kategori.trim();
      target.satuan = nextSatuan;
      target.stok_minimum = nextStokMin;
      return target;
    }

    const existing = await this.prisma.masterPerlengkapan.findUnique({
      where: { kode_perlengkapan: kode },
    });
    if (!existing) {
      throw new NotFoundException(`Perlengkapan ${kode} tidak ditemukan.`);
    }

    const nextSatuan = dto.satuan?.trim() || existing.satuan;
    const nextStokMin =
      dto.stok_minimum !== undefined
        ? Number(dto.stok_minimum)
        : Number(existing.stok_minimum);
    assertValidQuantityForUnit(nextStokMin, nextSatuan, 'Stok minimum');

    const updated = await this.prisma.masterPerlengkapan.update({
      where: { kode_perlengkapan: kode },
      data: {
        nama_perlengkapan:
          dto.nama_perlengkapan?.trim() || existing.nama_perlengkapan,
        kategori: dto.kategori?.trim() || existing.kategori,
        satuan: nextSatuan,
        stok_minimum: nextStokMin,
      },
    });
    return { ...updated, stok_minimum: Number(updated.stok_minimum) };
  }

  async deleteMaster(kodeRaw: string) {
    const kode = kodeRaw.trim().toUpperCase();

    if (this.prisma.useDemoMode) {
      const index = this.demo.masterPerlengkapan.findIndex(
        (m) => m.kode_perlengkapan === kode,
      );
      if (index < 0) {
        throw new NotFoundException(`Perlengkapan ${kode} tidak ditemukan.`);
      }
      const hasRelations =
        this.demo.perlengkapanMasuk.some(
          (m) => m.kode_perlengkapan === kode,
        ) ||
        this.demo.pemakaianMaterial.some(
          (p) => p.jenis === 'perlengkapan' && p.kode_material === kode,
        ) ||
        this.demo.penyesuaianStok.some(
          (a) => a.jenis_item === 'perlengkapan' && a.kode_item === kode,
        );
      if (hasRelations) {
        throw new ConflictException(
          `Perlengkapan ${kode} tidak dapat dihapus karena masih memiliki riwayat stok atau pemakaian.`,
        );
      }
      this.demo.masterPerlengkapan.splice(index, 1);
      return { kode_perlengkapan: kode, deleted: true };
    }

    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.masterPerlengkapan.findUnique({
          where: { kode_perlengkapan: kode },
        });
        if (!existing) {
          throw new NotFoundException(`Perlengkapan ${kode} tidak ditemukan.`);
        }
        const [masuk, pemakaian, penyesuaian] = await Promise.all([
          tx.perlengkapanMasuk.count({
            where: { kode_perlengkapan: kode },
          }),
          tx.pemakaianMaterialBatch.count({
            where: {
              jenis: JenisMaterial.perlengkapan,
              kode_material: kode,
            },
          }),
          tx.penyesuaianStok.count({
            where: {
              jenis_item: JenisMaterial.perlengkapan,
              kode_item: kode,
            },
          }),
        ]);
        if (masuk + pemakaian + penyesuaian > 0) {
          throw new ConflictException(
            `Perlengkapan ${kode} tidak dapat dihapus karena masih memiliki riwayat stok atau pemakaian.`,
          );
        }
        await tx.masterPerlengkapan.delete({
          where: { kode_perlengkapan: kode },
        });
        return { kode_perlengkapan: kode, deleted: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  /**
   * F-02: List riwayat perlengkapan masuk
   */
  async listMasuk() {
    if (this.prisma.useDemoMode) {
      return [...this.demo.perlengkapanMasuk]
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id - a.id)
        .map((row) => {
          const master = this.demo.masterPerlengkapan.find(
            (m) => m.kode_perlengkapan === row.kode_perlengkapan,
          );
          return {
            ...row,
            nama_perlengkapan:
              master?.nama_perlengkapan ?? row.kode_perlengkapan,
            satuan: master?.satuan ?? 'pcs',
          };
        });
    }

    const rows = await this.prisma.perlengkapanMasuk.findMany({
      include: { masterperlengkapan: true },
      orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
    });
    return rows.map((r) => ({
      id: r.id,
      tanggal: r.tanggal.toISOString().slice(0, 10),
      kode_perlengkapan: r.kode_perlengkapan,
      nama_perlengkapan: r.masterperlengkapan.nama_perlengkapan,
      satuan: r.masterperlengkapan.satuan,
      jumlah: Number(r.jumlah),
      catatan: r.catatan,
      dicatat_oleh: r.dicatat_oleh,
    }));
  }

  /**
   * F-02: Catat perlengkapan masuk + log aktivitas (R-10)
   */
  async createMasuk(dto: CreatePerlengkapanMasukDto) {
    const kode = dto.kode_perlengkapan?.trim().toUpperCase();
    const jumlah = Number(dto.jumlah);
    const tanggalStr =
      dto.tanggal?.trim() || new Date().toISOString().slice(0, 10);
    const dicatatOleh = dto.dicatat_oleh ?? 2;

    if (!kode) {
      throw new BadRequestException('Kode perlengkapan wajib dipilih.');
    }
    if (!Number.isFinite(jumlah) || jumlah <= 0) {
      throw new BadRequestException('Jumlah masuk harus lebih dari 0.');
    }

    if (this.prisma.useDemoMode) {
      const master = this.demo.masterPerlengkapan.find(
        (m) => m.kode_perlengkapan === kode,
      );
      if (!master) {
        throw new NotFoundException(`Perlengkapan ${kode} tidak ditemukan.`);
      }
      assertValidQuantityForUnit(jumlah, master.satuan, 'Jumlah masuk');
      const created = {
        id: this.demo.nextMasukId++,
        tanggal: tanggalStr,
        kode_perlengkapan: kode,
        jumlah,
        catatan: dto.catatan?.trim() || null,
        dicatat_oleh: dicatatOleh,
      };
      this.demo.perlengkapanMasuk.push(created);
      return {
        ...created,
        nama_perlengkapan: master.nama_perlengkapan,
        satuan: master.satuan,
      };
    }

    const master = await this.prisma.masterPerlengkapan.findUnique({
      where: { kode_perlengkapan: kode },
    });
    if (!master) {
      throw new NotFoundException(`Perlengkapan ${kode} tidak ditemukan.`);
    }
    assertValidQuantityForUnit(jumlah, master.satuan, 'Jumlah masuk');

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.perlengkapanMasuk.create({
        data: {
          tanggal: new Date(tanggalStr),
          kode_perlengkapan: kode,
          jumlah,
          catatan: dto.catatan?.trim() || null,
          dicatat_oleh: dicatatOleh,
        },
      });
      await tx.logAktivitas.create({
        data: {
          pengguna: dicatatOleh,
          aksi: 'PERLENGKAPAN_MASUK',
          data_baru: {
            id: row.id,
            kode_perlengkapan: kode,
            jumlah,
            tanggal: tanggalStr,
          },
        },
      });
      return row;
    });

    return {
      id: created.id,
      tanggal: created.tanggal.toISOString().slice(0, 10),
      kode_perlengkapan: created.kode_perlengkapan,
      nama_perlengkapan: master.nama_perlengkapan,
      satuan: master.satuan,
      jumlah: Number(created.jumlah),
      catatan: created.catatan,
      dicatat_oleh: created.dicatat_oleh,
    };
  }

  async deleteMasuk(id: number) {
    if (!Number.isInteger(id) || id < 1) {
      throw new BadRequestException('ID barang masuk tidak valid.');
    }
    if (this.prisma.useDemoMode) {
      const index = this.demo.perlengkapanMasuk.findIndex((r) => r.id === id);
      if (index < 0) {
        throw new NotFoundException(`Catatan barang masuk #${id} tidak ditemukan.`);
      }
      const existing = this.demo.perlengkapanMasuk[index];
      const item = (await this.getMonitoring()).items.find(
        (row) => row.kode_perlengkapan === existing.kode_perlengkapan,
      );
      if (!item || item.sisa - existing.jumlah < 0) {
        throw new ConflictException(
          `Catatan barang masuk #${id} tidak dapat dihapus karena akan membuat stok ${existing.kode_perlengkapan} menjadi minus.`,
        );
      }
      this.demo.perlengkapanMasuk.splice(index, 1);
      return { id, deleted: true };
    }

    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.perlengkapanMasuk.findUnique({
          where: { id },
        });
        if (!existing) {
          throw new NotFoundException(`Catatan barang masuk #${id} tidak ditemukan.`);
        }
        const [masuk, pemakaian, penyesuaian] = await Promise.all([
          tx.perlengkapanMasuk.aggregate({
            where: { kode_perlengkapan: existing.kode_perlengkapan },
            _sum: { jumlah: true },
          }),
          tx.pemakaianMaterialBatch.aggregate({
            where: {
              jenis: JenisMaterial.perlengkapan,
              kode_material: existing.kode_perlengkapan,
            },
            _sum: { jumlah_terpakai: true, jumlah_rusak: true },
          }),
          tx.penyesuaianStok.aggregate({
            where: {
              jenis_item: JenisMaterial.perlengkapan,
              kode_item: existing.kode_perlengkapan,
            },
            _sum: { selisih: true },
          }),
        ]);
        const sisa = calculateStockBalance({
          totalMasuk: Number(masuk._sum.jumlah ?? 0) - Number(existing.jumlah),
          totalTerpakai: Number(pemakaian._sum.jumlah_terpakai ?? 0),
          totalRusak: Number(pemakaian._sum.jumlah_rusak ?? 0),
          totalPenyesuaian: Number(penyesuaian._sum.selisih ?? 0),
        });
        if (sisa < 0) {
          throw new ConflictException(
            `Catatan barang masuk #${id} tidak dapat dihapus karena akan membuat stok ${existing.kode_perlengkapan} menjadi minus.`,
          );
        }
        await tx.perlengkapanMasuk.delete({ where: { id } });
        await tx.logAktivitas.create({
          data: {
            pengguna: existing.dicatat_oleh,
            aksi: 'HAPUS_PERLENGKAPAN_MASUK',
            data_lama: {
              id,
              kode_perlengkapan: existing.kode_perlengkapan,
              jumlah: Number(existing.jumlah),
            },
          },
        });
        return { id, deleted: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  /**
   * List riwayat penyesuaian stok perlengkapan
   */
  async listPenyesuaian() {
    if (this.prisma.useDemoMode) {
      return [...this.demo.penyesuaianStok]
        .filter((a) => a.jenis_item === 'perlengkapan')
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id - a.id)
        .map((row) => {
          const master = this.demo.masterPerlengkapan.find(
            (m) => m.kode_perlengkapan === row.kode_item,
          );
          return {
            ...row,
            nama_perlengkapan: master?.nama_perlengkapan ?? row.kode_item,
            satuan: master?.satuan ?? 'pcs',
          };
        });
    }

    const [rows, masters] = await Promise.all([
      this.prisma.penyesuaianStok.findMany({
        where: { jenis_item: JenisMaterial.perlengkapan },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.masterPerlengkapan.findMany(),
    ]);
    const masterMap = new Map(masters.map((m) => [m.kode_perlengkapan, m]));

    return rows.map((r) => {
      const m = masterMap.get(r.kode_item);
      return {
        id: r.id,
        tanggal: r.tanggal.toISOString().slice(0, 10),
        jenis_item: r.jenis_item,
        kode_item: r.kode_item,
        nama_perlengkapan: m?.nama_perlengkapan ?? r.kode_item,
        satuan: m?.satuan ?? 'pcs',
        selisih: Number(r.selisih),
        alasan: r.alasan,
        dicatat_oleh: r.dicatat_oleh,
      };
    });
  }

  /**
   * Penyesuaian stok (opname) perlengkapan: alasan wajib, menolak stok negatif (R-02 & R-10).
   */
  async createPenyesuaian(dto: CreatePenyesuaianPerlengkapanDto) {
    const kode = dto.kode_perlengkapan?.trim().toUpperCase();
    const selisih = Number(dto.selisih);
    const alasan = dto.alasan?.trim();
    const tanggalStr =
      dto.tanggal?.trim() || new Date().toISOString().slice(0, 10);
    const dicatatOleh = dto.dicatat_oleh ?? 3; // default Pengurus

    if (!kode) {
      throw new BadRequestException('Kode perlengkapan wajib dipilih.');
    }
    if (!Number.isFinite(selisih) || selisih === 0) {
      throw new BadRequestException('Selisih penyesuaian tidak boleh 0.');
    }
    if (!alasan || alasan.length < 3) {
      throw new BadRequestException(
        'Alasan penyesuaian wajib diisi (minimal 3 karakter).',
      );
    }

    const monitoring = await this.getMonitoring();
    const currentItem = monitoring.items.find(
      (i) => i.kode_perlengkapan === kode,
    );
    if (!currentItem) {
      throw new NotFoundException(`Perlengkapan ${kode} tidak ditemukan.`);
    }
    assertValidQuantityForUnit(selisih, currentItem.satuan, 'Selisih stok');

    const check = validateNonNegativeStock(currentItem.sisa, selisih);
    if (!check.valid) {
      throw new BadRequestException(check.message);
    }

    if (this.prisma.useDemoMode) {
      const created = {
        id: this.demo.nextPenyesuaianId++,
        tanggal: tanggalStr,
        jenis_item: 'perlengkapan' as const,
        kode_item: kode,
        selisih,
        alasan,
        dicatat_oleh: dicatatOleh,
      };
      this.demo.penyesuaianStok.push(created);
      return {
        ...created,
        nama_perlengkapan: currentItem.nama_perlengkapan,
        satuan: currentItem.satuan,
        sisa_baru: check.nextBalance,
      };
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.penyesuaianStok.create({
        data: {
          tanggal: new Date(tanggalStr),
          jenis_item: JenisMaterial.perlengkapan,
          kode_item: kode,
          selisih,
          alasan,
          dicatat_oleh: dicatatOleh,
        },
      });
      await tx.logAktivitas.create({
        data: {
          pengguna: dicatatOleh,
          aksi: 'PENYESUAIAN_STOK_PERLENGKAPAN',
          data_lama: { kode_item: kode, sisa: currentItem.sisa },
          data_baru: {
            kode_item: kode,
            selisih,
            sisa: check.nextBalance,
            alasan,
          },
        },
      });
      return row;
    });

    return {
      id: created.id,
      tanggal: created.tanggal.toISOString().slice(0, 10),
      jenis_item: created.jenis_item,
      kode_item: created.kode_item,
      nama_perlengkapan: currentItem.nama_perlengkapan,
      satuan: currentItem.satuan,
      selisih: Number(created.selisih),
      alasan: created.alasan,
      dicatat_oleh: created.dicatat_oleh,
      sisa_baru: check.nextBalance,
    };
  }

  async deletePenyesuaian(id: number) {
    if (!Number.isInteger(id) || id < 1) {
      throw new BadRequestException('ID penyesuaian stok tidak valid.');
    }
    if (this.prisma.useDemoMode) {
      const index = this.demo.penyesuaianStok.findIndex(
        (a) => a.id === id && a.jenis_item === 'perlengkapan',
      );
      if (index < 0) {
        throw new NotFoundException(`Penyesuaian stok #${id} tidak ditemukan.`);
      }
      const existing = this.demo.penyesuaianStok[index];
      const item = (await this.getMonitoring()).items.find(
        (row) => row.kode_perlengkapan === existing.kode_item,
      );
      if (!item || item.sisa - existing.selisih < 0) {
        throw new ConflictException(
          `Penyesuaian stok #${id} tidak dapat dihapus karena akan membuat stok ${existing.kode_item} menjadi minus.`,
        );
      }
      this.demo.penyesuaianStok.splice(index, 1);
      return { id, deleted: true };
    }

    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.penyesuaianStok.findFirst({
          where: { id, jenis_item: JenisMaterial.perlengkapan },
        });
        if (!existing) {
          throw new NotFoundException(`Penyesuaian stok #${id} tidak ditemukan.`);
        }
        const [masuk, pemakaian, penyesuaian] = await Promise.all([
          tx.perlengkapanMasuk.aggregate({
            where: { kode_perlengkapan: existing.kode_item },
            _sum: { jumlah: true },
          }),
          tx.pemakaianMaterialBatch.aggregate({
            where: {
              jenis: JenisMaterial.perlengkapan,
              kode_material: existing.kode_item,
            },
            _sum: { jumlah_terpakai: true, jumlah_rusak: true },
          }),
          tx.penyesuaianStok.aggregate({
            where: {
              jenis_item: JenisMaterial.perlengkapan,
              kode_item: existing.kode_item,
            },
            _sum: { selisih: true },
          }),
        ]);
        const sisa = calculateStockBalance({
          totalMasuk: Number(masuk._sum.jumlah ?? 0),
          totalTerpakai: Number(pemakaian._sum.jumlah_terpakai ?? 0),
          totalRusak: Number(pemakaian._sum.jumlah_rusak ?? 0),
          totalPenyesuaian:
            Number(penyesuaian._sum.selisih ?? 0) - Number(existing.selisih),
        });
        if (sisa < 0) {
          throw new ConflictException(
            `Penyesuaian stok #${id} tidak dapat dihapus karena akan membuat stok ${existing.kode_item} menjadi minus.`,
          );
        }
        await tx.penyesuaianStok.delete({ where: { id } });
        await tx.logAktivitas.create({
          data: {
            pengguna: existing.dicatat_oleh,
            aksi: 'HAPUS_PENYESUAIAN_STOK_PERLENGKAPAN',
            data_lama: {
              id,
              kode_item: existing.kode_item,
              selisih: Number(existing.selisih),
              alasan: existing.alasan,
            },
          },
        });
        return { id, deleted: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  /**
   * Rekap pemakaian perlengkapan per batch (dari PemakaianMaterialBatch).
   */
  async listRiwayatPemakaian() {
    if (this.prisma.useDemoMode) {
      return this.demo.pemakaianMaterial
        .filter((p) => p.jenis === 'perlengkapan')
        .map((p) => {
          const master = this.demo.masterPerlengkapan.find(
            (m) => m.kode_perlengkapan === p.kode_material,
          );
          const batch = this.demo.batches.find(
            (b) => b.kode_batch === p.kode_batch,
          );
          return {
            id: p.id,
            kode_batch: p.kode_batch,
            tanggal_produksi: batch?.tanggal_produksi ?? '-',
            kode_perlengkapan: p.kode_material,
            nama_perlengkapan: master?.nama_perlengkapan ?? p.kode_material,
            satuan: master?.satuan ?? 'pcs',
            jumlah_terpakai: p.jumlah_terpakai,
            jumlah_rusak: p.jumlah_rusak,
          };
        })
        .sort((a, b) => b.tanggal_produksi.localeCompare(a.tanggal_produksi));
    }

    const [rows, masters] = await Promise.all([
      this.prisma.pemakaianMaterialBatch.findMany({
        where: { jenis: JenisMaterial.perlengkapan },
        include: { batch: true },
        orderBy: { id: 'desc' },
      }),
      this.prisma.masterPerlengkapan.findMany(),
    ]);
    const masterMap = new Map(masters.map((m) => [m.kode_perlengkapan, m]));

    return rows.map((r) => {
      const m = masterMap.get(r.kode_material);
      return {
        id: r.id,
        kode_batch: r.kode_batch,
        tanggal_produksi: r.batch.tanggal_produksi.toISOString().slice(0, 10),
        kode_perlengkapan: r.kode_material,
        nama_perlengkapan: m?.nama_perlengkapan ?? r.kode_material,
        satuan: m?.satuan ?? 'pcs',
        jumlah_terpakai: Number(r.jumlah_terpakai),
        jumlah_rusak: Number(r.jumlah_rusak),
      };
    });
  }
}
