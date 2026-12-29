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
import { ulangiJikaBentrok } from '../common/ulangi-jika-bentrok';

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

function getTodayJakartaIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function parseIsoDateOrThrow(raw: unknown, fallbackIso: string): string {
  if (raw === undefined || raw === null || raw === '') {
    return fallbackIso;
  }
  if (typeof raw !== 'string') {
    throw new BadRequestException(
      'Format tanggal tidak valid (gunakan YYYY-MM-DD).',
    );
  }
  const trimmed = raw.trim();
  if (!trimmed) return fallbackIso;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new BadRequestException(
      'Format tanggal tidak valid (gunakan YYYY-MM-DD).',
    );
  }
  const [year, month, day] = trimmed.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new BadRequestException('Tanggal tidak valid.');
  }
  return trimmed;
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
          where: { deleted_at: null },
          orderBy: { kode_perlengkapan: 'asc' },
        }),
        this.prisma.perlengkapanMasuk.groupBy({
          by: ['kode_perlengkapan'],
          where: { deleted_at: null },
          _sum: { jumlah: true },
        }),
        this.prisma.pemakaianMaterialBatch.groupBy({
          by: ['kode_material'],
          where: { jenis: JenisMaterial.perlengkapan, deleted_at: null },
          _sum: { jumlah_terpakai: true, jumlah_rusak: true },
        }),
        this.prisma.penyesuaianStok.groupBy({
          by: ['kode_item'],
          where: { jenis_item: JenisMaterial.perlengkapan, deleted_at: null },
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

  private recordDemoLog(
    pengguna: number,
    aksi: string,
    dataLama: Record<string, unknown> | null,
    dataBaru: Record<string, unknown> | null,
  ) {
    this.demo.logAktivitas.unshift({
      id: this.demo.nextLogId++,
      waktu: new Date().toISOString(),
      pengguna,
      aksi,
      data_lama: dataLama,
      data_baru: dataBaru,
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
      where: { deleted_at: null },
      orderBy: { kode_perlengkapan: 'asc' },
    });
    return rows.map((r) => ({ ...r, stok_minimum: Number(r.stok_minimum) }));
  }

  /**
   * F-01: Create Master Perlengkapan
   */
  async createMaster(dto: CreateMasterPerlengkapanDto, userId = 1) {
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
      this.recordDemoLog(userId, 'TAMBAH_MASTER_PERLENGKAPAN', null, created);
      return created;
    }

    const existing = await this.prisma.masterPerlengkapan.findUnique({
      where: { kode_perlengkapan: kode },
    });
    if (existing) {
      if (!existing.deleted_at) {
        throw new ConflictException(
          `Kode perlengkapan ${kode} sudah terdaftar.`,
        );
      }

      const previousDeletedAt = existing.deleted_at;
      const restored = await this.prisma.$transaction(async (tx) => {
        const row = await tx.masterPerlengkapan.update({
          where: { kode_perlengkapan: kode },
          data: {
            nama_perlengkapan: nama,
            kategori,
            satuan,
            stok_minimum: stokMin,
            deleted_at: null,
            deleted_by: null,
          },
        });
        await tx.logAktivitas.create({
          data: {
            pengguna: userId,
            aksi: 'TAMBAH_MASTER_PERLENGKAPAN',
            data_lama: {
              kode_perlengkapan: existing.kode_perlengkapan,
              nama_perlengkapan: existing.nama_perlengkapan,
              kategori: existing.kategori,
              satuan: existing.satuan,
              stok_minimum: Number(existing.stok_minimum),
              deleted_at: previousDeletedAt.toISOString(),
              deleted_by: existing.deleted_by,
            },
            data_baru: {
              kode_perlengkapan: kode,
              nama_perlengkapan: nama,
              kategori,
              satuan,
              stok_minimum: stokMin,
              deleted_at: null,
              deleted_by: null,
            },
          },
        });
        return row;
      });
      return { ...restored, stok_minimum: Number(restored.stok_minimum) };
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.masterPerlengkapan.create({
        data: {
          kode_perlengkapan: kode,
          nama_perlengkapan: nama,
          kategori,
          satuan,
          stok_minimum: stokMin,
        },
      });
      await tx.logAktivitas.create({
        data: {
          pengguna: userId,
          aksi: 'TAMBAH_MASTER_PERLENGKAPAN',
          data_baru: {
            kode_perlengkapan: kode,
            nama_perlengkapan: nama,
            kategori,
            satuan,
            stok_minimum: stokMin,
          },
        },
      });
      return row;
    });
    return { ...created, stok_minimum: Number(created.stok_minimum) };
  }

  /**
   * F-01: Update Master Perlengkapan
   */
  async updateMaster(
    kodeRaw: string,
    dto: UpdateMasterPerlengkapanDto,
    userId = 1,
  ) {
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
      if (nextSatuan !== target.satuan) {
        const hasTx =
          this.demo.perlengkapanMasuk.some((r) => r.kode_perlengkapan === kode) ||
          this.demo.pemakaianMaterial.some(
            (r) => r.jenis === 'perlengkapan' && r.kode_material === kode,
          ) ||
          this.demo.penyesuaianStok.some(
            (r) => r.jenis_item === 'perlengkapan' && r.kode_item === kode,
          );
        if (hasTx) {
          throw new BadRequestException(
            'Satuan tidak dapat diubah karena perlengkapan sudah memiliki riwayat transaksi.',
          );
        }
      }
      const nextStokMin =
        dto.stok_minimum !== undefined
          ? Number(dto.stok_minimum)
          : target.stok_minimum;
      assertValidQuantityForUnit(nextStokMin, nextSatuan, 'Stok minimum');

      const oldData = { ...target };
      if (dto.nama_perlengkapan?.trim())
        target.nama_perlengkapan = dto.nama_perlengkapan.trim();
      if (dto.kategori?.trim()) target.kategori = dto.kategori.trim();
      target.satuan = nextSatuan;
      target.stok_minimum = nextStokMin;
      this.recordDemoLog(userId, 'UBAH_MASTER_PERLENGKAPAN', oldData, {
        ...target,
      });
      return target;
    }

    const existing = await this.prisma.masterPerlengkapan.findUnique({
      where: { kode_perlengkapan: kode },
    });
    if (!existing || existing.deleted_at) {
      throw new NotFoundException(`Perlengkapan ${kode} tidak ditemukan.`);
    }

    const nextSatuan = dto.satuan?.trim() || existing.satuan;
    if (nextSatuan !== existing.satuan) {
      const [masukCount, pemakaianCount, penyesuaianCount] = await Promise.all([
        this.prisma.perlengkapanMasuk.count({
          where: { kode_perlengkapan: kode, deleted_at: null },
        }),
        this.prisma.pemakaianMaterialBatch.count({
          where: { jenis: 'perlengkapan', kode_material: kode, deleted_at: null },
        }),
        this.prisma.penyesuaianStok.count({
          where: { jenis_item: 'perlengkapan', kode_item: kode, deleted_at: null },
        }),
      ]);
      if (masukCount + pemakaianCount + penyesuaianCount > 0) {
        throw new BadRequestException(
          'Satuan tidak dapat diubah karena perlengkapan sudah memiliki riwayat transaksi.',
        );
      }
    }
    const nextStokMin =
      dto.stok_minimum !== undefined
        ? Number(dto.stok_minimum)
        : Number(existing.stok_minimum);
    assertValidQuantityForUnit(nextStokMin, nextSatuan, 'Stok minimum');

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.masterPerlengkapan.update({
        where: { kode_perlengkapan: kode },
        data: {
          nama_perlengkapan:
            dto.nama_perlengkapan?.trim() || existing.nama_perlengkapan,
          kategori: dto.kategori?.trim() || existing.kategori,
          satuan: nextSatuan,
          stok_minimum: nextStokMin,
        },
      });
      await tx.logAktivitas.create({
        data: {
          pengguna: userId,
          aksi: 'UBAH_MASTER_PERLENGKAPAN',
          data_lama: {
            kode_perlengkapan: existing.kode_perlengkapan,
            nama_perlengkapan: existing.nama_perlengkapan,
            kategori: existing.kategori,
            satuan: existing.satuan,
            stok_minimum: Number(existing.stok_minimum),
          },
          data_baru: {
            kode_perlengkapan: row.kode_perlengkapan,
            nama_perlengkapan: row.nama_perlengkapan,
            kategori: row.kategori,
            satuan: row.satuan,
            stok_minimum: Number(row.stok_minimum),
          },
        },
      });
      return row;
    });
    return { ...updated, stok_minimum: Number(updated.stok_minimum) };
  }

  async deleteMaster(kodeRaw: string, userId = 1) {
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
      const [deleted] = this.demo.masterPerlengkapan.splice(index, 1);
      this.recordDemoLog(
        userId,
        'HAPUS_MASTER_PERLENGKAPAN',
        { ...deleted },
        {
          kode_perlengkapan: deleted.kode_perlengkapan,
          nama_perlengkapan: deleted.nama_perlengkapan,
          deleted_at: new Date().toISOString(),
          deleted_by: userId,
        },
      );
      return { kode_perlengkapan: kode, deleted: true };
    }

    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.masterPerlengkapan.findUnique({
          where: { kode_perlengkapan: kode },
        });
        if (!existing || existing.deleted_at) {
          throw new NotFoundException(`Perlengkapan ${kode} tidak ditemukan.`);
        }
        const deletedAt = new Date();
        await tx.masterPerlengkapan.update({
          where: { kode_perlengkapan: kode },
          data: { deleted_at: deletedAt, deleted_by: userId },
        });
        await tx.logAktivitas.create({
          data: {
            pengguna: userId,
            aksi: 'HAPUS_MASTER_PERLENGKAPAN',
            data_lama: {
              kode_perlengkapan: existing.kode_perlengkapan,
              nama_perlengkapan: existing.nama_perlengkapan,
              kategori: existing.kategori,
              satuan: existing.satuan,
              stok_minimum: Number(existing.stok_minimum),
            },
            data_baru: {
              kode_perlengkapan: existing.kode_perlengkapan,
              nama_perlengkapan: existing.nama_perlengkapan,
              deleted_at: deletedAt.toISOString(),
              deleted_by: userId,
            },
          },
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
      where: { deleted_at: null },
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
    const kode =
      typeof dto?.kode_perlengkapan === 'string'
        ? dto.kode_perlengkapan.trim().toUpperCase()
        : '';
    const jumlah = Number(dto?.jumlah);
    const tanggalStr = parseIsoDateOrThrow(dto?.tanggal, getTodayJakartaIso());
    const catatan =
      typeof dto?.catatan === 'string' ? dto.catatan.trim() || null : null;
    const dicatatOleh = dto?.dicatat_oleh ?? 2;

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
        catatan,
        dicatat_oleh: dicatatOleh,
      };
      this.demo.perlengkapanMasuk.push(created);
      this.recordDemoLog(dicatatOleh, 'PERLENGKAPAN_MASUK', null, {
        ...created,
        nama_perlengkapan: master.nama_perlengkapan,
      });
      return {
        ...created,
        nama_perlengkapan: master.nama_perlengkapan,
        satuan: master.satuan,
      };
    }

    const master = await this.prisma.masterPerlengkapan.findUnique({
      where: { kode_perlengkapan: kode },
    });
    if (!master || master.deleted_at) {
      throw new NotFoundException(`Perlengkapan ${kode} tidak ditemukan.`);
    }
    assertValidQuantityForUnit(jumlah, master.satuan, 'Jumlah masuk');

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.perlengkapanMasuk.create({
        data: {
          tanggal: new Date(tanggalStr),
          kode_perlengkapan: kode,
          jumlah,
          catatan,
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

  async deleteMasuk(id: number, userId = 1) {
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
      this.recordDemoLog(
        userId,
        'HAPUS_PERLENGKAPAN_MASUK',
        {
          id,
          kode_perlengkapan: existing.kode_perlengkapan,
          jumlah: existing.jumlah,
        },
        {
          id,
          kode_perlengkapan: existing.kode_perlengkapan,
          deleted_at: new Date().toISOString(),
          deleted_by: userId,
        },
      );
      return { id, deleted: true };
    }

    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.perlengkapanMasuk.findUnique({
          where: { id },
        });
        if (!existing || existing.deleted_at) {
          throw new NotFoundException(`Catatan barang masuk #${id} tidak ditemukan.`);
        }
        const [masuk, pemakaian, penyesuaian] = await Promise.all([
          tx.perlengkapanMasuk.aggregate({
            where: {
              kode_perlengkapan: existing.kode_perlengkapan,
              deleted_at: null,
            },
            _sum: { jumlah: true },
          }),
          tx.pemakaianMaterialBatch.aggregate({
            where: {
              jenis: JenisMaterial.perlengkapan,
              kode_material: existing.kode_perlengkapan,
              deleted_at: null,
            },
            _sum: { jumlah_terpakai: true, jumlah_rusak: true },
          }),
          tx.penyesuaianStok.aggregate({
            where: {
              jenis_item: JenisMaterial.perlengkapan,
              kode_item: existing.kode_perlengkapan,
              deleted_at: null,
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
        const deletedAt = new Date();
        await tx.perlengkapanMasuk.update({
          where: { id },
          data: { deleted_at: deletedAt, deleted_by: userId },
        });
        await tx.logAktivitas.create({
          data: {
            pengguna: userId,
            aksi: 'HAPUS_PERLENGKAPAN_MASUK',
            data_lama: {
              id,
              kode_perlengkapan: existing.kode_perlengkapan,
              jumlah: Number(existing.jumlah),
            },
            data_baru: {
              id,
              kode_perlengkapan: existing.kode_perlengkapan,
              deleted_at: deletedAt.toISOString(),
              deleted_by: userId,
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
        where: { jenis_item: JenisMaterial.perlengkapan, deleted_at: null },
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
    const kode =
      typeof dto?.kode_perlengkapan === 'string'
        ? dto.kode_perlengkapan.trim().toUpperCase()
        : '';
    const selisih = Number(dto?.selisih);
    const alasan = typeof dto?.alasan === 'string' ? dto.alasan.trim() : '';
    const tanggalStr = parseIsoDateOrThrow(dto?.tanggal, getTodayJakartaIso());
    const dicatatOleh = dto?.dicatat_oleh ?? 3; // default Pengurus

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
      this.recordDemoLog(
        dicatatOleh,
        'PENYESUAIAN_STOK_PERLENGKAPAN',
        { kode_item: kode, sisa: currentItem.sisa },
        {
          kode_item: kode,
          nama_perlengkapan: currentItem.nama_perlengkapan,
          selisih,
          sisa: check.nextBalance,
          alasan,
        },
      );
      return {
        ...created,
        nama_perlengkapan: currentItem.nama_perlengkapan,
        satuan: currentItem.satuan,
        sisa_baru: check.nextBalance,
      };
    }

    let sisaBaru = 0;
    const created = await ulangiJikaBentrok(() => this.prisma.$transaction(async (tx) => {
      const masuk = await tx.perlengkapanMasuk.aggregate({
        where: { kode_perlengkapan: kode, deleted_at: null },
        _sum: { jumlah: true },
      });
      const pakai = await tx.pemakaianMaterialBatch.aggregate({
        where: { jenis: JenisMaterial.perlengkapan, kode_material: kode, deleted_at: null },
        _sum: { jumlah_terpakai: true, jumlah_rusak: true },
      });
      const koreksi = await tx.penyesuaianStok.aggregate({
        where: { jenis_item: JenisMaterial.perlengkapan, kode_item: kode, deleted_at: null },
        _sum: { selisih: true },
      });
      const sisa = calculateStockBalance({
        totalMasuk: Number(masuk._sum.jumlah ?? 0),
        totalTerpakai: Number(pakai._sum.jumlah_terpakai ?? 0),
        totalRusak: Number(pakai._sum.jumlah_rusak ?? 0),
        totalPenyesuaian: Number(koreksi._sum.selisih ?? 0),
      });
      const cek = validateNonNegativeStock(sisa, selisih);
      if (!cek.valid) {
        throw new BadRequestException(cek.message);
      }
      sisaBaru = cek.nextBalance;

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
          data_lama: { kode_item: kode, sisa },
          data_baru: { kode_item: kode, selisih, sisa: sisaBaru, alasan },
        },
      });
      return row;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));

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
      sisa_baru: sisaBaru,
    };
  }

  async deletePenyesuaian(id: number, userId = 1) {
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
      this.recordDemoLog(
        userId,
        'HAPUS_PENYESUAIAN_STOK_PERLENGKAPAN',
        {
          id,
          kode_item: existing.kode_item,
          selisih: existing.selisih,
          alasan: existing.alasan,
        },
        {
          id,
          kode_item: existing.kode_item,
          deleted_at: new Date().toISOString(),
          deleted_by: userId,
        },
      );
      return { id, deleted: true };
    }

    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.penyesuaianStok.findFirst({
          where: {
            id,
            jenis_item: JenisMaterial.perlengkapan,
            deleted_at: null,
          },
        });
        if (!existing) {
          throw new NotFoundException(`Penyesuaian stok #${id} tidak ditemukan.`);
        }
        const [masuk, pemakaian, penyesuaian] = await Promise.all([
          tx.perlengkapanMasuk.aggregate({
            where: {
              kode_perlengkapan: existing.kode_item,
              deleted_at: null,
            },
            _sum: { jumlah: true },
          }),
          tx.pemakaianMaterialBatch.aggregate({
            where: {
              jenis: JenisMaterial.perlengkapan,
              kode_material: existing.kode_item,
              deleted_at: null,
            },
            _sum: { jumlah_terpakai: true, jumlah_rusak: true },
          }),
          tx.penyesuaianStok.aggregate({
            where: {
              jenis_item: JenisMaterial.perlengkapan,
              kode_item: existing.kode_item,
              deleted_at: null,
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
        const deletedAt = new Date();
        await tx.penyesuaianStok.update({
          where: { id },
          data: { deleted_at: deletedAt, deleted_by: userId },
        });
        await tx.logAktivitas.create({
          data: {
            pengguna: userId,
            aksi: 'HAPUS_PENYESUAIAN_STOK_PERLENGKAPAN',
            data_lama: {
              id,
              kode_item: existing.kode_item,
              selisih: Number(existing.selisih),
              alasan: existing.alasan,
            },
            data_baru: {
              id,
              kode_item: existing.kode_item,
              deleted_at: deletedAt.toISOString(),
              deleted_by: userId,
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
        where: { jenis: JenisMaterial.perlengkapan, deleted_at: null },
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

  /**
   * Riwayat perubahan & soft delete (LogAktivitas) untuk modul perlengkapan.
   */
  async listLogAktivitas() {
    const aksiList = [
      'TAMBAH_MASTER_PERLENGKAPAN',
      'UBAH_MASTER_PERLENGKAPAN',
      'HAPUS_MASTER_PERLENGKAPAN',
      'PERLENGKAPAN_MASUK',
      'HAPUS_PERLENGKAPAN_MASUK',
      'PENYESUAIAN_STOK_PERLENGKAPAN',
      'HAPUS_PENYESUAIAN_STOK_PERLENGKAPAN',
    ];

    if (this.prisma.useDemoMode) {
      const userMap = new Map(this.demo.pengguna.map((u) => [u.id, u]));
      return this.demo.logAktivitas
        .filter((l) => aksiList.includes(l.aksi))
        .map((l) => {
          const u = userMap.get(l.pengguna);
          return {
            id: l.id,
            waktu: l.waktu,
            pengguna: l.pengguna,
            nama_pengguna: u?.nama ?? `Pengguna #${l.pengguna}`,
            peran_pengguna: u?.peran ?? null,
            aksi: l.aksi,
            data_lama: l.data_lama ?? null,
            data_baru: l.data_baru ?? null,
          };
        });
    }

    const rows = await this.prisma.logAktivitas.findMany({
      where: { aksi: { in: aksiList } },
      orderBy: { waktu: 'desc' },
      take: 100,
    });

    const userIds = Array.from(new Set(rows.map((r) => r.pengguna)));
    const users = userIds.length
      ? await this.prisma.pengguna.findMany({
          where: { id: { in: userIds } },
          select: { id: true, nama: true, peran: true },
        })
      : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    return rows.map((r) => {
      const u = userMap.get(r.pengguna);
      return {
        id: r.id,
        waktu: r.waktu.toISOString(),
        pengguna: r.pengguna,
        nama_pengguna: u?.nama ?? `Pengguna #${r.pengguna}`,
        peran_pengguna: u?.peran ?? null,
        aksi: r.aksi,
        data_lama: (r.data_lama as Record<string, unknown> | null) ?? null,
        data_baru: (r.data_baru as Record<string, unknown> | null) ?? null,
      };
    });
  }
}
