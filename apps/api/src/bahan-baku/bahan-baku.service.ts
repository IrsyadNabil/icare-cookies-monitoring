import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JenisMaterial, Prisma } from '@prisma/client';
import { DemoStore } from '../common/demo-store';
import {
  allocateFefoLots,
  extractBahanLogOrder,
} from '../common/fefo-allocation';
import {
  calculateDaysRemaining,
  calculateStockBalance,
  hitungSisaLot,
  POLA_PEMUSNAHAN,
  getStockStatus,
  validateNonNegativeStock,
} from '../common/stock-rules';
import { PrismaService } from '../prisma/prisma.service';
import type {
  BahanLogRecord,
  BahanMasukRecord,
  BahanMonitoringItem,
  BahanNotification,
  CreateBahanMasukDto,
  CreateMasterBahanDto,
  CreatePenyesuaianBahanDto,
  ExpiryStatus,
  FefoLotAllocation,
  PenyesuaianBahanRecord,
  UpdateMasterBahanDto,
  UserRole,
} from './bahan-baku.dto';
import { ulangiJikaBentrok } from '../common/ulangi-jika-bentrok';

const DEFAULT_EXPIRY_WARNING_DAYS = 10;

@Injectable()
export class BahanBakuService {
  private readonly demoLogs: BahanLogRecord[] = [];
  private nextDemoLogId = 1;

  constructor(
    private readonly prisma: PrismaService,
    private readonly demo: DemoStore,
  ) {}

  private resolveParams(query?: {
    warningDays?: number;
    referenceDate?: string;
  }) {
    const warningDays =
      query?.warningDays && Number.isFinite(Number(query.warningDays))
        ? Math.max(1, Number(query.warningDays))
        : DEFAULT_EXPIRY_WARNING_DAYS;

    const referenceDate =
      query?.referenceDate?.trim() ||
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(
        new Date(),
      );

    return { warningDays, referenceDate };
  }

  // Nama dibandingkan tanpa membedakan huruf besar/kecil dan spasi berlebih
  private cekNamaDobel(
    nama: string,
    daftar: Array<{
      kode_bahan: string;
      nama_bahan?: string;
      deleted_at?: Date | string | null;
    }>,
    kodeSendiri?: string,
  ) {
    const rapikan = (v: string) => v.trim().replace(/\s+/g, ' ').toLowerCase();
    const dobel = daftar.find(
      (m) =>
        !m.deleted_at &&
        m.kode_bahan !== kodeSendiri &&
        rapikan(m.nama_bahan ?? '') === rapikan(nama),
    );
    if (dobel) {
      throw new ConflictException(
        `Bahan "${dobel.nama_bahan}" sudah ada (${dobel.kode_bahan}).`,
      );
    }
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private getExpiryStatus(
    expiryDate: string | null | undefined,
    warningDays: number,
    referenceDate: string,
  ): { status: ExpiryStatus; daysRemaining: number | null } {
    if (!expiryDate) {
      return { status: 'tidak_ada', daysRemaining: null };
    }
    const daysRemaining = calculateDaysRemaining(expiryDate, referenceDate);
    if (daysRemaining <= 0) {
      return { status: 'kedaluwarsa', daysRemaining };
    }
    if (daysRemaining <= warningDays) {
      return { status: 'mendekati', daysRemaining };
    }
    return { status: 'aman', daysRemaining };
  }

  private buildFefoLots(
    masukList: BahanMasukRecord[],
    sisaLot: Map<number, number>,
    warningDays: number,
    referenceDate: string,
  ): FefoLotAllocation[] {
    const sorted = [...masukList].sort((a, b) => {
      const expA = a.tgl_kedaluwarsa ?? '9999-12-31';
      const expB = b.tgl_kedaluwarsa ?? '9999-12-31';
      if (expA !== expB) return expA.localeCompare(expB);
      if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
      return a.id - b.id;
    });

    return sorted.map((lot) => {
      const perkiraanSisa = sisaLot.get(lot.id) ?? lot.jumlah;
      const expInfo = this.getExpiryStatus(
        lot.tgl_kedaluwarsa,
        warningDays,
        referenceDate,
      );

      return {
        id_masuk: lot.id,
        tanggal_masuk: lot.tanggal,
        sumber: lot.sumber,
        no_lot: lot.no_lot ?? null,
        tgl_sangrai: lot.tgl_sangrai ?? null,
        tgl_kedaluwarsa: lot.tgl_kedaluwarsa ?? null,
        jumlah_awal: lot.jumlah,
        perkiraan_sisa: perkiraanSisa,
        sisa_hari: expInfo.daysRemaining,
        expiry_status: expInfo.status,
      };
    });
  }

  private buildNotifications(
    items: BahanMonitoringItem[],
  ): BahanNotification[] {
    const notifications: BahanNotification[] = [];

    for (const row of items) {
      if (row.status === 'Habis') {
        notifications.push({
          id: `habis-${row.kode_bahan}`,
          kode_bahan: row.kode_bahan,
          nama_bahan: row.nama_bahan,
          level: 'kritis',
          kategori: 'habis',
          judul: `Stok ${row.nama_bahan} habis`,
          pesan: `Sisa 0 ${row.satuan} (batas minimum ${row.stok_minimum} ${row.satuan}).`,
        });
      } else if (row.status === 'Stok menipis') {
        notifications.push({
          id: `menipis-${row.kode_bahan}`,
          kode_bahan: row.kode_bahan,
          nama_bahan: row.nama_bahan,
          level: 'peringatan',
          kategori: 'stok_menipis',
          judul: `Stok ${row.nama_bahan} menipis`,
          pesan: `Sisa ${row.sisa} ${row.satuan} (batas minimum ${row.stok_minimum} ${row.satuan}).`,
        });
      }

      if (
        row.nearest_expiry &&
        row.sisa > 0 &&
        (row.expiry_status === 'kedaluwarsa' || row.expiry_status === 'mendekati')
      ) {
        const days = row.nearest_expiry_days ?? 0;
        notifications.push({
          id: `exp-${row.kode_bahan}`,
          kode_bahan: row.kode_bahan,
          nama_bahan: row.nama_bahan,
          level: row.expiry_status === 'kedaluwarsa' ? 'kritis' : 'peringatan',
          kategori: 'bahan_kedaluwarsa',
          judul:
            row.expiry_status === 'kedaluwarsa'
              ? `Bahan ${row.nama_bahan} kedaluwarsa`
              : `Bahan ${row.nama_bahan} mendekati kedaluwarsa`,
          pesan:
            days <= 0
              ? `Tanggal kedaluwarsa ${row.nearest_expiry} telah lewat. Pisahkan lot terkait.`
              : `Kedaluwarsa dalam ${days} hari (${row.nearest_expiry}). Pakai lebih dulu (FEFO).`,
        });
      }
    }

    return notifications.sort((a, b) => {
      if (a.level === b.level) return 0;
      return a.level === 'kritis' ? -1 : 1;
    });
  }

  private async loadRawBahanData(): Promise<{
    masters: Array<{
      kode_bahan: string;
      nama_bahan: string;
      satuan: string;
      stok_minimum: number;
      deleted_at?: Date | string | null;
    }>;
    masukList: BahanMasukRecord[];
    pemakaianList: Array<{
      id: number;
      kode_batch: string;
      tanggal_produksi: string;
      nama_produk: string;
      kode_material: string;
      id_bahan_masuk: number | null;
      jumlah_terpakai: number;
      jumlah_rusak: number;
    }>;
    penyesuaianList: PenyesuaianBahanRecord[];
    logOrder: ReturnType<typeof extractBahanLogOrder>;
  }> {
    if (this.prisma.useDemoMode) {
      return {
        masters: this.demo.masterBahan.map((m) => ({ ...m })),
        masukList: this.demo.bahanMasuk.map((r) => ({
          id: r.id,
          tanggal: r.tanggal,
          kode_bahan: r.kode_bahan,
          jumlah: r.jumlah,
          sumber: r.sumber,
          no_lot: r.no_lot ?? null,
          tgl_sangrai: r.tgl_sangrai ?? null,
          tgl_kedaluwarsa: r.tgl_kedaluwarsa ?? null,
          catatan: r.catatan ?? null,
          dicatat_oleh: r.dicatat_oleh,
        })),
        pemakaianList: this.demo.pemakaianMaterial
          .filter((p) => p.jenis === 'bahan')
          .map((p) => {
            const batch = this.demo.batches.find(
              (b) => b.kode_batch === p.kode_batch,
            );
            return {
              id: p.id,
              kode_batch: p.kode_batch,
              tanggal_produksi: batch?.tanggal_produksi ?? '-',
              nama_produk: batch?.nama_produk ?? '-',
              kode_material: p.kode_material,
              id_bahan_masuk: p.id_bahan_masuk ?? null,
              jumlah_terpakai: p.jumlah_terpakai,
              jumlah_rusak: p.jumlah_rusak,
            };
          }),
        penyesuaianList: this.demo.penyesuaianStok
          .filter((s) => s.jenis_item === 'bahan')
          .map((s) => ({
            id: s.id,
            tanggal: s.tanggal,
            jenis_item: 'bahan' as const,
            kode_item: s.kode_item,
            selisih: s.selisih,
            alasan: s.alasan,
            dicatat_oleh: s.dicatat_oleh,
          })),
        logOrder: extractBahanLogOrder(this.demoLogs),
      };
    }

    const [masters, masukRows, pemakaianRows, penyesuaianRows, logRows] =
      await Promise.all([
        this.prisma.masterBahan.findMany({
          where: { deleted_at: null },
          orderBy: { kode_bahan: 'asc' },
        }),
        this.prisma.bahanMasuk.findMany({
          where: { deleted_at: null },
          orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        }),
        this.prisma.pemakaianMaterialBatch.findMany({
          where: { jenis: JenisMaterial.bahan, deleted_at: null },
          include: { batch: { include: { produk: true } } },
          orderBy: { id: 'desc' },
        }),
        this.prisma.penyesuaianStok.findMany({
          where: { jenis_item: JenisMaterial.bahan, deleted_at: null },
          orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        }),
        this.prisma.logAktivitas.findMany({
          where: { aksi: { in: ['CATAT_BAHAN_MASUK', 'PENYESUAIAN_STOK'] } },
          select: { id: true, waktu: true, aksi: true, data_baru: true },
          orderBy: { id: 'asc' },
        }),
      ]);

    return {
      masters: masters.map((m) => ({
        kode_bahan: m.kode_bahan,
        nama_bahan: m.nama_bahan,
        satuan: m.satuan,
        stok_minimum: Number(m.stok_minimum),
        deleted_at: m.deleted_at,
      })),
      masukList: masukRows.map((r) => ({
        id: r.id,
        tanggal: r.tanggal.toISOString().slice(0, 10),
        kode_bahan: r.kode_bahan,
        jumlah: Number(r.jumlah),
        sumber: r.sumber,
        no_lot: r.no_lot,
        tgl_sangrai: r.tgl_sangrai
          ? r.tgl_sangrai.toISOString().slice(0, 10)
          : null,
        tgl_kedaluwarsa: r.tgl_kedaluwarsa
          ? r.tgl_kedaluwarsa.toISOString().slice(0, 10)
          : null,
        catatan: r.catatan,
        dicatat_oleh: r.dicatat_oleh,
      })),
      pemakaianList: pemakaianRows.map((p) => ({
        id: p.id,
        kode_batch: p.kode_batch,
        tanggal_produksi: p.batch.tanggal_produksi.toISOString().slice(0, 10),
        nama_produk: p.batch.produk.nama_produk,
        kode_material: p.kode_material,
        id_bahan_masuk: p.id_bahan_masuk,
        jumlah_terpakai: Number(p.jumlah_terpakai),
        jumlah_rusak: Number(p.jumlah_rusak),
      })),
      penyesuaianList: penyesuaianRows.map((s) => ({
        id: s.id,
        tanggal: s.tanggal.toISOString().slice(0, 10),
        jenis_item: 'bahan' as const,
        kode_item: s.kode_item,
        selisih: Number(s.selisih),
        alasan: s.alasan,
        dicatat_oleh: s.dicatat_oleh,
      })),
      logOrder: extractBahanLogOrder(logRows),
    };
  }

  private computeSummaryItems(
    raw: Awaited<ReturnType<BahanBakuService['loadRawBahanData']>>,
    warningDays: number,
    referenceDate: string,
  ): Array<BahanMonitoringItem & { fefo_lots: FefoLotAllocation[] }> {
    // Bahan yang sudah dihapus (soft delete) tidak ikut ditampilkan
    return raw.masters.filter((m) => !m.deleted_at).map((m) => {
      const masukRows = raw.masukList.filter(
        (r) => r.kode_bahan === m.kode_bahan,
      );
      const pemakaianRows = raw.pemakaianList.filter(
        (p) => p.kode_material === m.kode_bahan,
      );
      const penyesuaianRows = raw.penyesuaianList.filter(
        (s) => s.kode_item === m.kode_bahan,
      );

      const totalMasuk = this.round2(
        masukRows.reduce((acc, r) => acc + r.jumlah, 0),
      );
      const totalTerpakai = this.round2(
        pemakaianRows.reduce((acc, p) => acc + p.jumlah_terpakai, 0),
      );
      const totalRusak = this.round2(
        pemakaianRows.reduce((acc, p) => acc + p.jumlah_rusak, 0),
      );
      const totalPenyesuaian = this.round2(
        penyesuaianRows.reduce((acc, s) => acc + s.selisih, 0),
      );

      const sisa = calculateStockBalance({
        totalMasuk,
        totalTerpakai,
        totalRusak,
        totalPenyesuaian,
      });

      const fefoLots = allocateFefoLots({
        masukList: masukRows.map((r) => ({
          id: r.id,
          tanggal: r.tanggal,
          jumlah: r.jumlah,
          sumber: r.sumber,
          no_lot: r.no_lot ?? null,
          tgl_sangrai: r.tgl_sangrai ?? null,
          tgl_kedaluwarsa: r.tgl_kedaluwarsa ?? null,
          orderKey: raw.logOrder.masukOrder.get(r.id),
        })),
        pemakaianList: pemakaianRows.map((p) => ({
          id: p.id,
          tanggal: p.tanggal_produksi,
          id_bahan_masuk: p.id_bahan_masuk,
          jumlah_terpakai: p.jumlah_terpakai,
          jumlah_rusak: p.jumlah_rusak,
        })),
        penyesuaianList: penyesuaianRows.map((s) => ({
          id: s.id,
          tanggal: s.tanggal,
          selisih: s.selisih,
          alasan: s.alasan,
          orderKey: raw.logOrder.getPenyesuaianOrder({
            id: s.id,
            kode_item: s.kode_item,
            selisih: s.selisih,
            alasan: s.alasan,
          }),
        })),
        warningDays,
        referenceDate,
      });

      const expiredActiveLots = fefoLots.filter(
        (l) => l.perkiraan_sisa > 0 && l.expiry_status === 'kedaluwarsa',
      );
      const stokKedaluwarsa = this.round2(
        expiredActiveLots.reduce((acc, l) => acc + l.perkiraan_sisa, 0),
      );
      const stokLayakPakai = Math.max(0, this.round2(sisa - stokKedaluwarsa));
      const jumlahLotKedaluwarsa = expiredActiveLots.length;
      const expiredExpiries = Array.from(
        new Set(
          expiredActiveLots
            .map((l) => l.tgl_kedaluwarsa)
            .filter((d): d is string => Boolean(d)),
        ),
      ).sort();
      const status = getStockStatus(stokLayakPakai, m.stok_minimum);

      const activeLotWithExpiry = fefoLots.find(
        (l) => l.perkiraan_sisa > 0 && l.tgl_kedaluwarsa,
      );
      const fallbackLotWithExpiry = fefoLots.find((l) => l.tgl_kedaluwarsa);
      const nearestLot =
        activeLotWithExpiry ?? (sisa <= 0 ? fallbackLotWithExpiry : null);
      const nearestExpiry = nearestLot?.tgl_kedaluwarsa ?? null;
      const expiryInfo = this.getExpiryStatus(
        nearestExpiry,
        warningDays,
        referenceDate,
      );

      const sortedMasukDesc = [...masukRows].sort(
        (a, b) => b.tanggal.localeCompare(a.tanggal) || b.id - a.id,
      );
      const sortedPenyesuaianDesc = [...penyesuaianRows].sort(
        (a, b) => b.tanggal.localeCompare(a.tanggal) || b.id - a.id,
      );

      return {
        kode_bahan: m.kode_bahan,
        nama_bahan: m.nama_bahan,
        satuan: m.satuan,
        stok_minimum: m.stok_minimum,
        total_masuk: totalMasuk,
        total_terpakai: totalTerpakai,
        total_rusak: totalRusak,
        total_penyesuaian: totalPenyesuaian,
        sisa,
        stok_kedaluwarsa: stokKedaluwarsa,
        stok_layak_pakai: stokLayakPakai,
        jumlah_lot_kedaluwarsa: jumlahLotKedaluwarsa,
        expired_expiries: expiredExpiries,
        status,
        nearest_expiry: nearestExpiry,
        nearest_expiry_days: expiryInfo.daysRemaining,
        expiry_status: expiryInfo.status,
        last_masuk: sortedMasukDesc[0] ?? null,
        last_penyesuaian: sortedPenyesuaianDesc[0] ?? null,
        fefo_lots: fefoLots,
      };
    });
  }

  // Kalau kode BHN- milik bahan yang sudah dihapus, pakai nomor berikutnya
  private pilihKodeBaru(
    usulan: string,
    semua: Array<{ kode_bahan: string; deleted_at?: Date | string | null }>,
  ): string {
    const lama = semua.find((m) => m.kode_bahan === usulan);
    if (!lama) return usulan;
    if (!lama.deleted_at || !usulan.startsWith('BHN-')) {
      throw new ConflictException(`Kode bahan ${usulan} sudah terdaftar.`);
    }
    const nomor =
      Math.max(
        0,
        ...semua
          .filter((m) => m.kode_bahan.startsWith('BHN-'))
          .map((m) => Number(m.kode_bahan.slice(4)) || 0),
      ) + 1;
    return `BHN-${String(nomor).padStart(2, '0')}`;
  }

  private async loadUserMap(
    userIds: number[],
  ): Promise<Map<number, { nama: string; peran: UserRole }>> {
    const uniqueIds = Array.from(
      new Set(userIds.filter((id) => Number.isInteger(id) && id > 0)),
    );
    if (uniqueIds.length === 0 || this.prisma.useDemoMode) {
      return new Map();
    }

    const users = await this.prisma.pengguna.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, nama: true, peran: true },
    });

    return new Map(
      users.map((u) => [u.id, { nama: u.nama, peran: u.peran as UserRole }]),
    );
  }

  private recordDemoLog(
    pengguna: number,
    aksi: string,
    dataLama: Record<string, unknown> | null,
    dataBaru: Record<string, unknown> | null,
  ) {
    this.demoLogs.unshift({
      id: this.nextDemoLogId++,
      waktu: new Date().toISOString(),
      pengguna,
      aksi,
      data_lama: dataLama,
      data_baru: dataBaru,
    });
  }

  /**
   * A-10, A-04, A-11, A-12: Monitoring stok bahan baku, filter status/search, dan peringatan.
   */
  async getMonitoring(filters?: {
    status?: string;
    search?: string;
    warningDays?: number;
    referenceDate?: string;
  }) {
    const { warningDays, referenceDate } = this.resolveParams(filters);
    const raw = await this.loadRawBahanData();
    const allItems = this.computeSummaryItems(raw, warningDays, referenceDate);

    const filtered = allItems
      .filter((item) => {
        if (filters?.status && filters.status !== 'semua') {
          const target = filters.status.toLowerCase();
          if (target === 'menipis' && item.status !== 'Stok menipis') {
            return false;
          }
          if (target === 'habis' && item.status !== 'Habis') {
            return false;
          }
          if (target === 'kedaluwarsa' && item.stok_kedaluwarsa <= 0) {
            return false;
          }
          if (
            target !== 'menipis' &&
            target !== 'habis' &&
            target !== 'kedaluwarsa' &&
            item.status.toLowerCase() !== target
          ) {
            return false;
          }
        }
        if (filters?.search?.trim()) {
          const q = filters.search.trim().toLowerCase();
          const matched =
            item.nama_bahan.toLowerCase().includes(q) ||
            item.kode_bahan.toLowerCase().includes(q);
          if (!matched) return false;
        }
        return true;
      })
      .map(({ fefo_lots: _omit, ...item }) => item);

    const notifications = this.buildNotifications(allItems);

    return {
      mode: this.prisma.useDemoMode ? 'demo' : 'database',
      referenceDate,
      warningDays,
      summary: {
        totalJenis: allItems.length,
        stokAman: allItems.filter((i) => i.status === 'Aman').length,
        stokMenipis: allItems.filter((i) => i.status === 'Stok menipis').length,
        stokHabis: allItems.filter((i) => i.status === 'Habis').length,
        mendekatiKedaluwarsa: allItems.filter(
          (i) => i.sisa > 0 && i.expiry_status === 'mendekati',
        ).length,
        sudahKedaluwarsa: allItems.filter(
          (i) => i.sisa > 0 && i.expiry_status === 'kedaluwarsa',
        ).length,
      },
      items: filtered,
      notifications,
    };
  }

  /**
   * Detail lengkap satu bahan baku: ringkasan, FEFO lots, riwayat masuk, pemakaian batch, & penyesuaian.
   */
  async getDetail(
    kodeRaw: string,
    query?: { warningDays?: number; referenceDate?: string },
  ) {
    const kode = kodeRaw.trim().toUpperCase();
    const { warningDays, referenceDate } = this.resolveParams(query);
    const raw = await this.loadRawBahanData();
    const items = this.computeSummaryItems(raw, warningDays, referenceDate);
    const target = items.find((i) => i.kode_bahan === kode);
    if (!target) {
      throw new NotFoundException(`Bahan baku ${kode} tidak ditemukan.`);
    }

    const { fefo_lots, ...summary } = target;
    const riwayatMasuk = raw.masukList
      .filter((r) => r.kode_bahan === kode)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id - a.id);
    const riwayatPemakaian = raw.pemakaianList
      .filter((p) => p.kode_material === kode)
      .sort((a, b) => b.tanggal_produksi.localeCompare(a.tanggal_produksi));
    const rawPenyesuaian = raw.penyesuaianList
      .filter((s) => s.kode_item === kode)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id - a.id);
    const userMap = await this.loadUserMap(
      [...riwayatMasuk, ...rawPenyesuaian].map((r) => r.dicatat_oleh),
    );
    const riwayatPenyesuaian = rawPenyesuaian.map((s) => ({
      ...s,
      nama_pencatat: userMap.get(s.dicatat_oleh)?.nama,
    }));

    return {
      mode: this.prisma.useDemoMode ? 'demo' : 'database',
      referenceDate,
      warningDays,
      summary,
      fefo_lots,
      riwayat_masuk: riwayatMasuk.map((r) => ({
        ...r,
        nama_pencatat: userMap.get(r.dicatat_oleh)?.nama,
      })),
      riwayat_pemakaian: riwayatPemakaian,
      riwayat_penyesuaian: riwayatPenyesuaian,
    };
  }

  /**
   * A-07: Daftar master bahan baku.
   */
  async listMaster() {
    if (this.prisma.useDemoMode) {
      return this.demo.masterBahan;
    }
    const rows = await this.prisma.masterBahan.findMany({
      where: { deleted_at: null },
      orderBy: { kode_bahan: 'asc' },
    });
    return rows.map((r) => ({
      kode_bahan: r.kode_bahan,
      nama_bahan: r.nama_bahan,
      satuan: r.satuan,
      stok_minimum: Number(r.stok_minimum),
    }));
  }

  /**
   * A-07: Tambah master bahan baku baru (Admin).
   */
  async createMaster(dto: CreateMasterBahanDto, dicatatOleh = 1) {
    const kode = dto.kode_bahan?.trim().toUpperCase();
    const nama = dto.nama_bahan?.trim();
    const satuan = dto.satuan?.trim();
    const stokMin = Number(dto.stok_minimum);

    if (!kode || !nama || !satuan) {
      throw new BadRequestException(
        'Kode bahan, nama bahan, dan satuan wajib diisi.',
      );
    }
    if (!/^[A-Z0-9-]+$/.test(kode)) {
      throw new BadRequestException(
        'Kode bahan hanya boleh berisi huruf, angka, dan tanda hubung (-).',
      );
    }
    if (!Number.isFinite(stokMin) || stokMin < 0) {
      throw new BadRequestException('Stok minimum harus berupa angka >= 0.');
    }

    if (this.prisma.useDemoMode) {
      if (this.demo.masterBahan.some((m) => m.kode_bahan === kode)) {
        throw new ConflictException(`Kode bahan ${kode} sudah terdaftar.`);
      }
      this.cekNamaDobel(nama, this.demo.masterBahan);
      const created = {
        kode_bahan: kode,
        nama_bahan: nama,
        satuan,
        stok_minimum: this.round2(stokMin),
      };
      this.demo.masterBahan.push(created);
      this.recordDemoLog(dicatatOleh, 'TAMBAH_MASTER_BAHAN', null, created);
      return created;
    }

    // Ambil semua, termasuk yang sudah dihapus, karena kodenya tidak boleh dipakai lagi
    const semua = await this.prisma.masterBahan.findMany({
      select: { kode_bahan: true, nama_bahan: true, deleted_at: true },
    });
    this.cekNamaDobel(nama, semua);
    const kodeBaru = this.pilihKodeBaru(kode, semua);

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.masterBahan.create({
        data: {
          kode_bahan: kodeBaru,
          nama_bahan: nama,
          satuan,
          stok_minimum: this.round2(stokMin),
        },
      });
      await tx.logAktivitas.create({
        data: {
          pengguna: dicatatOleh,
          aksi: 'TAMBAH_MASTER_BAHAN',
          data_baru: {
            kode_bahan: kodeBaru,
            nama_bahan: nama,
            satuan,
            stok_minimum: this.round2(stokMin),
          },
        },
      });
      return row;
    });

    return {
      kode_bahan: created.kode_bahan,
      nama_bahan: created.nama_bahan,
      satuan: created.satuan,
      stok_minimum: Number(created.stok_minimum),
    };
  }

  /**
   * A-07: Ubah master bahan baku (Admin).
   */
  async updateMaster(
    kodeRaw: string,
    dto: UpdateMasterBahanDto,
    dicatatOleh = 1,
  ) {
    const kode = kodeRaw.trim().toUpperCase();

    if (dto.stok_minimum !== undefined) {
      const n = Number(dto.stok_minimum);
      if (!Number.isFinite(n) || n < 0) {
        throw new BadRequestException('Stok minimum harus berupa angka >= 0.');
      }
    }

    if (this.prisma.useDemoMode) {
      const target = this.demo.masterBahan.find((m) => m.kode_bahan === kode);
      if (!target) {
        throw new NotFoundException(`Bahan baku ${kode} tidak ditemukan.`);
      }
      if (dto.nama_bahan?.trim()) {
        this.cekNamaDobel(dto.nama_bahan, this.demo.masterBahan, kode);
      }
      const nextSatuan = dto.satuan?.trim();
      if (nextSatuan && nextSatuan !== target.satuan) {
        const hasTx =
          this.demo.bahanMasuk.some((r) => r.kode_bahan === kode) ||
          this.demo.pemakaianMaterial.some(
            (r) => r.jenis === 'bahan' && r.kode_material === kode,
          ) ||
          this.demo.penyesuaianStok.some(
            (r) => r.jenis_item === 'bahan' && r.kode_item === kode,
          );
        if (hasTx) {
          throw new BadRequestException(
            'Satuan tidak dapat diubah karena bahan baku sudah memiliki riwayat transaksi.',
          );
        }
      }
      const oldData = { ...target };
      if (dto.nama_bahan?.trim()) target.nama_bahan = dto.nama_bahan.trim();
      if (nextSatuan) target.satuan = nextSatuan;
      if (dto.stok_minimum !== undefined) {
        target.stok_minimum = this.round2(Number(dto.stok_minimum));
      }
      this.recordDemoLog(dicatatOleh, 'UBAH_MASTER_BAHAN', oldData, {
        ...target,
      });
      return target;
    }

    const existing = await this.prisma.masterBahan.findUnique({
      where: { kode_bahan: kode },
    });
    if (!existing || existing.deleted_at) {
      throw new NotFoundException(`Bahan baku ${kode} tidak ditemukan.`);
    }

    // Hanya dicek kalau namanya diganti, supaya data lama yang sudah dobel tetap bisa diedit
    const namaBaru = dto.nama_bahan?.trim();
    if (namaBaru && namaBaru !== existing.nama_bahan) {
      const semua = await this.prisma.masterBahan.findMany({
        where: { deleted_at: null },
        select: { kode_bahan: true, nama_bahan: true },
      });
      this.cekNamaDobel(namaBaru, semua, kode);
    }

    const nextSatuan = dto.satuan?.trim();
    if (nextSatuan && nextSatuan !== existing.satuan) {
      const [masukCount, pemakaianCount, penyesuaianCount] = await Promise.all([
        this.prisma.bahanMasuk.count({ where: { kode_bahan: kode, deleted_at: null } }),
        this.prisma.pemakaianMaterialBatch.count({
          where: { jenis: 'bahan', kode_material: kode, deleted_at: null },
        }),
        this.prisma.penyesuaianStok.count({
          where: { jenis_item: 'bahan', kode_item: kode, deleted_at: null },
        }),
      ]);
      if (masukCount + pemakaianCount + penyesuaianCount > 0) {
        throw new BadRequestException(
          'Satuan tidak dapat diubah karena bahan baku sudah memiliki riwayat transaksi.',
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.masterBahan.update({
        where: { kode_bahan: kode },
        data: {
          nama_bahan: dto.nama_bahan?.trim() || existing.nama_bahan,
          satuan: dto.satuan?.trim() || existing.satuan,
          stok_minimum:
            dto.stok_minimum !== undefined
              ? this.round2(Number(dto.stok_minimum))
              : existing.stok_minimum,
        },
      });
      await tx.logAktivitas.create({
        data: {
          pengguna: dicatatOleh,
          aksi: 'UBAH_MASTER_BAHAN',
          data_lama: {
            kode_bahan: existing.kode_bahan,
            nama_bahan: existing.nama_bahan,
            satuan: existing.satuan,
            stok_minimum: Number(existing.stok_minimum),
          },
          data_baru: {
            kode_bahan: row.kode_bahan,
            nama_bahan: row.nama_bahan,
            satuan: row.satuan,
            stok_minimum: Number(row.stok_minimum),
          },
        },
      });
      return row;
    });

    return {
      kode_bahan: updated.kode_bahan,
      nama_bahan: updated.nama_bahan,
      satuan: updated.satuan,
      stok_minimum: Number(updated.stok_minimum),
    };
  }

  // Soft delete: bahan disembunyikan, riwayat stok dan pemakaiannya tetap tersimpan
  async deleteMaster(kodeRaw: string, dicatatOleh = 1) {
    const kode = kodeRaw.trim().toUpperCase();

    if (this.prisma.useDemoMode) {
      const index = this.demo.masterBahan.findIndex(
        (m) => m.kode_bahan === kode,
      );
      if (index < 0) {
        throw new NotFoundException(`Bahan baku ${kode} tidak ditemukan.`);
      }
      const hasRelations =
        this.demo.bahanMasuk.some((r) => r.kode_bahan === kode) ||
        this.demo.pemakaianMaterial.some(
          (p) => p.jenis === 'bahan' && p.kode_material === kode,
        ) ||
        this.demo.penyesuaianStok.some(
          (s) => s.jenis_item === 'bahan' && s.kode_item === kode,
        );
      if (hasRelations) {
        throw new ConflictException(
          `Master bahan ${kode} tidak dapat dihapus karena masih memiliki riwayat stok atau pemakaian.`,
        );
      }
      const [deleted] = this.demo.masterBahan.splice(index, 1);
      this.recordDemoLog(
        dicatatOleh,
        'HAPUS_MASTER_BAHAN',
        {
          kode_bahan: deleted.kode_bahan,
          nama_bahan: deleted.nama_bahan,
          satuan: deleted.satuan,
          stok_minimum: deleted.stok_minimum,
        },
        null,
      );
      return { kode_bahan: kode, deleted: true };
    }

    const existing = await this.prisma.masterBahan.findUnique({
      where: { kode_bahan: kode },
    });
    if (!existing || existing.deleted_at) {
      throw new NotFoundException(`Bahan baku ${kode} tidak ditemukan.`);
    }

    const deletedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.masterBahan.update({
        where: { kode_bahan: kode },
        data: { deleted_at: deletedAt, deleted_by: dicatatOleh },
      });
      await tx.logAktivitas.create({
        data: {
          pengguna: dicatatOleh,
          aksi: 'HAPUS_MASTER_BAHAN',
          data_lama: {
            kode_bahan: existing.kode_bahan,
            nama_bahan: existing.nama_bahan,
            satuan: existing.satuan,
            stok_minimum: Number(existing.stok_minimum),
          },
          data_baru: {
            kode_bahan: existing.kode_bahan,
            nama_bahan: existing.nama_bahan,
            deleted_at: deletedAt.toISOString(),
            deleted_by: dicatatOleh,
          },
        },
      });
    });
    return { kode_bahan: kode, deleted: true };
  }

  /**
   * A-01, A-06, A-08: Riwayat bahan masuk.
   */
  async listMasuk(kodeBahan?: string): Promise<BahanMasukRecord[]> {
    const filterKode = kodeBahan?.trim().toUpperCase();

    if (this.prisma.useDemoMode) {
      return [...this.demo.bahanMasuk]
        .filter((r) => !filterKode || r.kode_bahan === filterKode)
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id - a.id)
        .map((r) => {
          const m = this.demo.masterBahan.find(
            (x) => x.kode_bahan === r.kode_bahan,
          );
          return {
            id: r.id,
            tanggal: r.tanggal,
            kode_bahan: r.kode_bahan,
            nama_bahan: m?.nama_bahan ?? r.kode_bahan,
            satuan: m?.satuan ?? 'kg',
            jumlah: r.jumlah,
            sumber: r.sumber,
            no_lot: r.no_lot ?? null,
            tgl_sangrai: r.tgl_sangrai ?? null,
            tgl_kedaluwarsa: r.tgl_kedaluwarsa ?? null,
            catatan: r.catatan ?? null,
            dicatat_oleh: r.dicatat_oleh,
          };
        });
    }

    const rows = await this.prisma.bahanMasuk.findMany({
      where: {
        deleted_at: null,
        ...(filterKode ? { kode_bahan: filterKode } : {}),
      },
      include: { masterbahan: true },
      orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
    });

    return rows.map((r) => ({
      id: r.id,
      tanggal: r.tanggal.toISOString().slice(0, 10),
      kode_bahan: r.kode_bahan,
      nama_bahan: r.masterbahan.nama_bahan,
      satuan: r.masterbahan.satuan,
      jumlah: Number(r.jumlah),
      sumber: r.sumber,
      no_lot: r.no_lot,
      tgl_sangrai: r.tgl_sangrai
        ? r.tgl_sangrai.toISOString().slice(0, 10)
        : null,
      tgl_kedaluwarsa: r.tgl_kedaluwarsa
        ? r.tgl_kedaluwarsa.toISOString().slice(0, 10)
        : null,
      catatan: r.catatan,
      dicatat_oleh: r.dicatat_oleh,
    }));
  }

  /**
   * A-01, A-06, A-08: Catat stok bahan masuk + log aktivitas.
   */
  async createMasuk(dto: CreateBahanMasukDto): Promise<BahanMasukRecord> {
    const kode = dto.kode_bahan?.trim().toUpperCase();
    const jumlah = Number(dto.jumlah);
    const sumber = dto.sumber?.trim();
    const tanggalStr =
      dto.tanggal?.trim() || new Date().toISOString().slice(0, 10);
    const dicatatOleh = dto.dicatat_oleh ?? 2;

    if (!kode) {
      throw new BadRequestException('Kode bahan wajib dipilih.');
    }
    if (!Number.isFinite(jumlah) || jumlah <= 0) {
      throw new BadRequestException('Jumlah masuk harus lebih dari 0.');
    }
    if (!sumber) {
      throw new BadRequestException(
        'Sumber bahan (pembelian / hasil penepungan) wajib diisi.',
      );
    }

    if (!dto.tgl_kedaluwarsa?.trim()) {
      throw new BadRequestException('Tanggal kedaluwarsa wajib diisi.');
    }

    const roundedJumlah = this.round2(jumlah);
    const noLot = dto.no_lot?.trim() || null;
    const tglSangrai = dto.tgl_sangrai?.trim() || null;
    const tglKedaluwarsa = dto.tgl_kedaluwarsa?.trim() || null;
    const catatan = dto.catatan?.trim() || null;

    if (this.prisma.useDemoMode) {
      const master = this.demo.masterBahan.find((m) => m.kode_bahan === kode);
      if (!master) {
        throw new NotFoundException(`Bahan baku ${kode} tidak ditemukan.`);
      }
      const nextId =
        this.demo.bahanMasuk.reduce((max, r) => Math.max(max, r.id), 0) + 1;
      const created = {
        id: nextId,
        tanggal: tanggalStr,
        kode_bahan: kode,
        jumlah: roundedJumlah,
        sumber,
        no_lot: noLot,
        tgl_sangrai: tglSangrai,
        tgl_kedaluwarsa: tglKedaluwarsa,
        catatan,
        dicatat_oleh: dicatatOleh,
      };
      this.demo.bahanMasuk.push(created);
      this.recordDemoLog(dicatatOleh, 'CATAT_BAHAN_MASUK', null, created);
      return {
        ...created,
        nama_bahan: master.nama_bahan,
        satuan: master.satuan,
      };
    }

    const master = await this.prisma.masterBahan.findUnique({
      where: { kode_bahan: kode },
    });
    if (!master || master.deleted_at) {
      throw new NotFoundException(`Bahan baku ${kode} tidak ditemukan.`);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.bahanMasuk.create({
        data: {
          tanggal: new Date(tanggalStr),
          kode_bahan: kode,
          jumlah: roundedJumlah,
          sumber,
          no_lot: noLot,
          tgl_sangrai: tglSangrai ? new Date(tglSangrai) : null,
          tgl_kedaluwarsa: tglKedaluwarsa ? new Date(tglKedaluwarsa) : null,
          catatan,
          dicatat_oleh: dicatatOleh,
        },
      });
      await tx.logAktivitas.create({
        data: {
          pengguna: dicatatOleh,
          aksi: 'CATAT_BAHAN_MASUK',
          data_baru: {
            id: row.id,
            kode_bahan: kode,
            jumlah: roundedJumlah,
            sumber,
            no_lot: noLot,
            tgl_sangrai: tglSangrai,
            tgl_kedaluwarsa: tglKedaluwarsa,
            tanggal: tanggalStr,
          },
        },
      });
      return row;
    });

    return {
      id: created.id,
      tanggal: created.tanggal.toISOString().slice(0, 10),
      kode_bahan: created.kode_bahan,
      nama_bahan: master.nama_bahan,
      satuan: master.satuan,
      jumlah: Number(created.jumlah),
      sumber: created.sumber,
      no_lot: created.no_lot,
      tgl_sangrai: created.tgl_sangrai
        ? created.tgl_sangrai.toISOString().slice(0, 10)
        : null,
      tgl_kedaluwarsa: created.tgl_kedaluwarsa
        ? created.tgl_kedaluwarsa.toISOString().slice(0, 10)
        : null,
      catatan: created.catatan,
      dicatat_oleh: created.dicatat_oleh,
    };
  }

  async deleteMasuk(id: number, dicatatOleh = 1) {
    if (this.prisma.useDemoMode) {
      const index = this.demo.bahanMasuk.findIndex((r) => r.id === id);
      if (index < 0) {
        throw new NotFoundException(`Catatan bahan masuk #${id} tidak ditemukan.`);
      }
      const existing = this.demo.bahanMasuk[index];
      if (
        this.demo.pemakaianMaterial.some(
          (p) => p.jenis === 'bahan' && p.id_bahan_masuk === id,
        )
      ) {
        throw new ConflictException(
          `Catatan bahan masuk #${id} tidak dapat dihapus karena sudah dipakai pada batch produksi.`,
        );
      }
      const item = (await this.getMonitoring()).items.find(
        (row) => row.kode_bahan === existing.kode_bahan,
      );
      if (!item || this.round2(item.sisa - existing.jumlah) < 0) {
        throw new ConflictException(
          `Catatan bahan masuk #${id} tidak dapat dihapus karena akan membuat stok ${existing.kode_bahan} menjadi minus.`,
        );
      }
      this.demo.bahanMasuk.splice(index, 1);
      this.recordDemoLog(
        dicatatOleh,
        'HAPUS_BAHAN_MASUK',
        {
          id,
          kode_bahan: existing.kode_bahan,
          jumlah: existing.jumlah,
        },
        null,
      );
      return { id, deleted: true };
    }

    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.bahanMasuk.findUnique({ where: { id } });
        if (!existing || existing.deleted_at) {
          throw new NotFoundException(`Catatan bahan masuk #${id} tidak ditemukan.`);
        }
        const linkedUsage = await tx.pemakaianMaterialBatch.count({
          where: { id_bahan_masuk: id, deleted_at: null },
        });
        if (linkedUsage > 0) {
          throw new ConflictException(
            `Catatan bahan masuk #${id} tidak dapat dihapus karena sudah dipakai pada batch produksi.`,
          );
        }

        const [masuk, pemakaian, penyesuaian] = await Promise.all([
          tx.bahanMasuk.aggregate({
            where: { kode_bahan: existing.kode_bahan, deleted_at: null },
            _sum: { jumlah: true },
          }),
          tx.pemakaianMaterialBatch.aggregate({
            where: {
              jenis: JenisMaterial.bahan,
              kode_material: existing.kode_bahan,
              deleted_at: null,
            },
            _sum: { jumlah_terpakai: true, jumlah_rusak: true },
          }),
          tx.penyesuaianStok.aggregate({
            where: {
              jenis_item: JenisMaterial.bahan,
              kode_item: existing.kode_bahan,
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
            `Catatan bahan masuk #${id} tidak dapat dihapus karena akan membuat stok ${existing.kode_bahan} menjadi minus.`,
          );
        }

        const deletedAt = new Date();
        await tx.bahanMasuk.update({
          where: { id },
          data: { deleted_at: deletedAt, deleted_by: dicatatOleh },
        });
        await tx.logAktivitas.create({
          data: {
            pengguna: dicatatOleh,
            aksi: 'HAPUS_BAHAN_MASUK',
            data_lama: {
              id,
              kode_bahan: existing.kode_bahan,
              jumlah: Number(existing.jumlah),
            },
            data_baru: {
              id,
              deleted_at: deletedAt.toISOString(),
              deleted_by: dicatatOleh,
            },
          },
        });
        return { id, deleted: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  /**
   * A-05: Daftar penyesuaian stok (opname) bahan baku.
   */
  async listPenyesuaian(kodeBahan?: string): Promise<PenyesuaianBahanRecord[]> {
    const filterKode = kodeBahan?.trim().toUpperCase();

    if (this.prisma.useDemoMode) {
      return [...this.demo.penyesuaianStok]
        .filter(
          (s) =>
            s.jenis_item === 'bahan' &&
            (!filterKode || s.kode_item === filterKode),
        )
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id - a.id)
        .map((s) => {
          const m = this.demo.masterBahan.find(
            (x) => x.kode_bahan === s.kode_item,
          );
          return {
            id: s.id,
            tanggal: s.tanggal,
            jenis_item: 'bahan' as const,
            kode_item: s.kode_item,
            nama_bahan: m?.nama_bahan ?? s.kode_item,
            satuan: m?.satuan ?? 'kg',
            selisih: s.selisih,
            alasan: s.alasan,
            dicatat_oleh: s.dicatat_oleh,
          };
        });
    }

    const [rows, masters] = await Promise.all([
      this.prisma.penyesuaianStok.findMany({
        where: {
          jenis_item: JenisMaterial.bahan,
          deleted_at: null,
          ...(filterKode ? { kode_item: filterKode } : {}),
        },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.masterBahan.findMany(),
    ]);
    const masterMap = new Map(masters.map((m) => [m.kode_bahan, m]));
    const userMap = await this.loadUserMap(rows.map((r) => r.dicatat_oleh));

    return rows.map((r) => {
      const m = masterMap.get(r.kode_item);
      return {
        id: r.id,
        tanggal: r.tanggal.toISOString().slice(0, 10),
        jenis_item: 'bahan' as const,
        kode_item: r.kode_item,
        nama_bahan: m?.nama_bahan ?? r.kode_item,
        satuan: m?.satuan ?? 'kg',
        selisih: Number(r.selisih),
        alasan: r.alasan,
        dicatat_oleh: r.dicatat_oleh,
        nama_pencatat: userMap.get(r.dicatat_oleh)?.nama,
      };
    });
  }

  /**
   * A-05, R-02, R-10: Penyesuaian stok bahan baku (alasan wajib, menolak stok negatif).
   */
  async createPenyesuaian(dto: CreatePenyesuaianBahanDto) {
    const kode = dto.kode_bahan?.trim().toUpperCase();
    const selisih = Number(dto.selisih);
    let alasan = dto.alasan?.trim();
    const tanggalStr =
      dto.tanggal?.trim() || new Date().toISOString().slice(0, 10);
    const dicatatOleh = dto.dicatat_oleh ?? 3;

    if (!kode) {
      throw new BadRequestException('Kode bahan wajib dipilih.');
    }
    if (!Number.isFinite(selisih) || selisih === 0) {
      throw new BadRequestException('Selisih penyesuaian tidak boleh 0.');
    }
    if (!alasan || alasan.length < 3) {
      throw new BadRequestException(
        'Alasan penyesuaian wajib diisi (minimal 3 karakter).',
      );
    }

    const roundedSelisih = this.round2(selisih);
    const monitoring = await this.getMonitoring();
    const currentItem = monitoring.items.find((i) => i.kode_bahan === kode);
    if (!currentItem) {
      throw new NotFoundException(`Bahan baku ${kode} tidak ditemukan.`);
    }

    if (dto.buang_kedaluwarsa) {
      const maksimal = currentItem.stok_kedaluwarsa;
      if (roundedSelisih >= 0 || -roundedSelisih > maksimal) {
        throw new BadRequestException(
          `Jumlah dibuang melebihi stok kedaluwarsa (${maksimal} ${currentItem.satuan}).`,
        );
      }
      // Penanda supaya pengurangan diambil dari lot kedaluwarsa dan masuk laporan
      if (!POLA_PEMUSNAHAN.test(alasan)) {
        alasan = `Pemusnahan kedaluwarsa: ${alasan}`;
      }
    }

    const check = validateNonNegativeStock(currentItem.sisa, roundedSelisih);
    if (!check.valid) {
      throw new BadRequestException(check.message);
    }

    if (this.prisma.useDemoMode) {
      const created = {
        id: this.demo.nextPenyesuaianId++,
        tanggal: tanggalStr,
        jenis_item: 'bahan' as const,
        kode_item: kode,
        selisih: roundedSelisih,
        alasan,
        dicatat_oleh: dicatatOleh,
      };
      this.demo.penyesuaianStok.push(created);
      this.recordDemoLog(
        dicatatOleh,
        'PENYESUAIAN_STOK',
        { kode_item: kode, sisa: currentItem.sisa },
        {
          id: created.id,
          kode_item: kode,
          selisih: roundedSelisih,
          sisa: check.nextBalance,
          alasan,
        },
      );
      return {
        ...created,
        nama_bahan: currentItem.nama_bahan,
        satuan: currentItem.satuan,
        sisa_baru: check.nextBalance,
      };
    }

    let sisaBaru = 0;
    const created = await ulangiJikaBentrok(() => this.prisma.$transaction(async (tx) => {
      const masuk = await tx.bahanMasuk.aggregate({
        where: { kode_bahan: kode, deleted_at: null },
        _sum: { jumlah: true },
      });
      const pakai = await tx.pemakaianMaterialBatch.aggregate({
        where: { jenis: JenisMaterial.bahan, kode_material: kode, deleted_at: null },
        _sum: { jumlah_terpakai: true, jumlah_rusak: true },
      });
      const koreksi = await tx.penyesuaianStok.aggregate({
        where: { jenis_item: JenisMaterial.bahan, kode_item: kode, deleted_at: null },
        _sum: { selisih: true },
      });
      const sisa = calculateStockBalance({
        totalMasuk: Number(masuk._sum.jumlah ?? 0),
        totalTerpakai: Number(pakai._sum.jumlah_terpakai ?? 0),
        totalRusak: Number(pakai._sum.jumlah_rusak ?? 0),
        totalPenyesuaian: Number(koreksi._sum.selisih ?? 0),
      });
      const cek = validateNonNegativeStock(sisa, roundedSelisih);
      if (!cek.valid) {
        throw new BadRequestException(cek.message);
      }
      sisaBaru = cek.nextBalance;

      const row = await tx.penyesuaianStok.create({
        data: {
          tanggal: new Date(tanggalStr),
          jenis_item: JenisMaterial.bahan,
          kode_item: kode,
          selisih: roundedSelisih,
          alasan,
          dicatat_oleh: dicatatOleh,
        },
      });
      await tx.logAktivitas.create({
        data: {
          pengguna: dicatatOleh,
          aksi: 'PENYESUAIAN_STOK',
          data_lama: { kode_item: kode, sisa },
          data_baru: {
            id: row.id,
            kode_item: kode,
            selisih: roundedSelisih,
            sisa: sisaBaru,
            alasan,
          },
        },
      });
      return row;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));

    return {
      id: created.id,
      tanggal: created.tanggal.toISOString().slice(0, 10),
      jenis_item: 'bahan' as const,
      kode_item: created.kode_item,
      nama_bahan: currentItem.nama_bahan,
      satuan: currentItem.satuan,
      selisih: Number(created.selisih),
      alasan: created.alasan,
      dicatat_oleh: created.dicatat_oleh,
      sisa_baru: sisaBaru,
    };
  }

  async deletePenyesuaian(id: number, dicatatOleh = 1) {
    if (this.prisma.useDemoMode) {
      const index = this.demo.penyesuaianStok.findIndex(
        (s) => s.id === id && s.jenis_item === 'bahan',
      );
      if (index < 0) {
        throw new NotFoundException(`Penyesuaian stok #${id} tidak ditemukan.`);
      }
      const existing = this.demo.penyesuaianStok[index];
      const item = (await this.getMonitoring()).items.find(
        (row) => row.kode_bahan === existing.kode_item,
      );
      if (!item || this.round2(item.sisa - existing.selisih) < 0) {
        throw new ConflictException(
          `Penyesuaian stok #${id} tidak dapat dihapus karena akan membuat stok ${existing.kode_item} menjadi minus.`,
        );
      }
      this.demo.penyesuaianStok.splice(index, 1);
      this.recordDemoLog(
        dicatatOleh,
        'HAPUS_PENYESUAIAN_STOK',
        {
          id,
          kode_item: existing.kode_item,
          selisih: existing.selisih,
          alasan: existing.alasan,
        },
        null,
      );
      return { id, deleted: true };
    }

    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.penyesuaianStok.findFirst({
          where: { id, jenis_item: JenisMaterial.bahan, deleted_at: null },
        });
        if (!existing) {
          throw new NotFoundException(`Penyesuaian stok #${id} tidak ditemukan.`);
        }

        const [masuk, pemakaian, penyesuaian] = await Promise.all([
          tx.bahanMasuk.aggregate({
            where: { kode_bahan: existing.kode_item, deleted_at: null },
            _sum: { jumlah: true },
          }),
          tx.pemakaianMaterialBatch.aggregate({
            where: {
              jenis: JenisMaterial.bahan,
              kode_material: existing.kode_item,
              deleted_at: null,
            },
            _sum: { jumlah_terpakai: true, jumlah_rusak: true },
          }),
          tx.penyesuaianStok.aggregate({
            where: {
              jenis_item: JenisMaterial.bahan,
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
          data: { deleted_at: deletedAt, deleted_by: dicatatOleh },
        });
        await tx.logAktivitas.create({
          data: {
            pengguna: dicatatOleh,
            aksi: 'HAPUS_PENYESUAIAN_STOK',
            data_lama: {
              id,
              kode_item: existing.kode_item,
              selisih: Number(existing.selisih),
              alasan: existing.alasan,
            },
            data_baru: {
              id,
              deleted_at: deletedAt.toISOString(),
              deleted_by: dicatatOleh,
            },
          },
        });
        return { id, deleted: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  /**
   * A-02, A-09: Riwayat pemakaian bahan baku per batch produksi.
   */
  async listRiwayatPemakaian(kodeBahan?: string) {
    const filterKode = kodeBahan?.trim().toUpperCase();
    const raw = await this.loadRawBahanData();
    const masterMap = new Map(raw.masters.map((m) => [m.kode_bahan, m]));

    return raw.pemakaianList
      .filter((p) => !filterKode || p.kode_material === filterKode)
      .map((p) => {
        const m = masterMap.get(p.kode_material);
        return {
          ...p,
          nama_bahan: m?.nama_bahan ?? p.kode_material,
          satuan: m?.satuan ?? 'kg',
        };
      })
      .sort((a, b) => b.tanggal_produksi.localeCompare(a.tanggal_produksi));
  }

  /**
   * E-04 & R-10: Riwayat perubahan (LogAktivitas) untuk modul bahan baku.
   */
  async listLogAktivitas(): Promise<BahanLogRecord[]> {
    if (this.prisma.useDemoMode) {
      return this.demoLogs;
    }

    const rows = await this.prisma.logAktivitas.findMany({
      where: {
        aksi: {
          in: [
            'TAMBAH_MASTER_BAHAN',
            'UBAH_MASTER_BAHAN',
            'CATAT_BAHAN_MASUK',
            'PENYESUAIAN_STOK',
            'HAPUS_MASTER_BAHAN',
            'HAPUS_BAHAN_MASUK',
            'HAPUS_PENYESUAIAN_STOK',
          ],
        },
      },
      orderBy: { waktu: 'desc' },
      take: 100,
    });

    const userMap = await this.loadUserMap(rows.map((r) => r.pengguna));

    return rows.map((r) => {
      const user = userMap.get(r.pengguna);
      return {
        id: r.id,
        waktu: r.waktu.toISOString(),
        pengguna: r.pengguna,
        nama_pengguna: user?.nama,
        peran_pengguna: user?.peran,
        aksi: r.aksi,
        data_lama: (r.data_lama as Record<string, unknown> | null) ?? null,
        data_baru: (r.data_baru as Record<string, unknown> | null) ?? null,
      };
    });
  }
}