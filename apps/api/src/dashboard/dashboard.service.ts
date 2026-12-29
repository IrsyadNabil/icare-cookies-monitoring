import { Injectable } from '@nestjs/common';
import { JenisMaterial } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DemoStore } from '../common/demo-store';
import { PerlengkapanService } from '../perlengkapan/perlengkapan.service';
import {
  BatchStatus,
  calculateBatchStatus,
  calculateDaysRemaining,
  calculateStockBalance,
  getStockStatus,
  sortBatchesFefo,
  StockStatus,
} from '../common/stock-rules';

export interface MaterialSummaryRow {
  kode: string;
  nama: string;
  satuan: string;
  kategori?: string;
  ukuran?: string;
  total_masuk: number;
  total_terpakai: number;
  total_rusak: number;
  total_penyesuaian: number;
  sisa: number;
  stok_minimum: number;
  status: StockStatus;
}

export interface BatchSummaryRow {
  kode_batch: string;
  tanggal_produksi: string;
  kode_produk: string;
  nama_produk: string;
  jumlah_diproduksi: number;
  jumlah_reject: number;
  jumlah_keluar: number;
  sisa: number;
  tanggal_expired: string;
  sisa_hari: number;
  status: BatchStatus;
  pelaksana: string;
}

export interface BahanExpiryWarning {
  id_masuk: number;
  kode_bahan: string;
  nama_bahan: string;
  tanggal_kedaluwarsa: string;
  sisa_hari: number;
  jumlah: number;
  satuan: string;
  status: 'Expired' | 'Mendekati kedaluwarsa';
}

export interface InAppNotification {
  id: string;
  level: 'kritis' | 'peringatan';
  kategori:
    | 'batch_expired'
    | 'batch_mendekati_expired'
    | 'stok_menipis'
    | 'bahan_kedaluwarsa';
  judul: string;
  pesan: string;
  targetPath: string;
  tanggal?: string;
}

export interface DashboardQuery {
  status?: string;
  produk?: string;
  kategoriPerlengkapan?: string;
  warningDays?: number;
  referenceDate?: string;
}

const DEFAULT_WARNING_DAYS = 10;
const DEMO_REFERENCE_DATE = '2026-11-23';

function getTodayJakartaIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly demo: DemoStore,
    private readonly perlengkapanService: PerlengkapanService,
  ) {}

  private resolveParams(query?: DashboardQuery) {
    const warningDays =
      query?.warningDays && Number.isFinite(Number(query.warningDays))
        ? Math.max(1, Number(query.warningDays))
        : DEFAULT_WARNING_DAYS;

    const referenceDate =
      query?.referenceDate?.trim() ||
      (this.prisma.useDemoMode ? DEMO_REFERENCE_DATE : getTodayJakartaIso());

    return { warningDays, referenceDate };
  }

  /**
   * E-02: Dashboard ringkasan (V-01 s.d. V-06)
   */
  async getDashboard(query?: DashboardQuery) {
    const { warningDays, referenceDate } = this.resolveParams(query);

    const [
      bahanBaku,
      kemasan,
      label,
      perlengkapanRes,
      allBatches,
      rawBahanExpiryWarnings,
    ] = await Promise.all([
      this.getBahanSummary(referenceDate),
      this.getKemasanSummary(),
      this.getLabelSummary(),
      this.perlengkapanService.getMonitoring({
        kategori: query?.kategoriPerlengkapan,
      }),
      this.getBatchSummary(warningDays, referenceDate),
      this.getBahanExpiryWarnings(warningDays, referenceDate),
    ]);

    // Skip expiry alerts for ingredients whose remaining stock is already depleted (O(n) time & space)
    const bahanSisaMap = new Map(bahanBaku.map((b) => [b.kode, b.sisa]));
    const bahanExpiryWarnings = rawBahanExpiryWarnings.filter(
      (w) => (bahanSisaMap.get(w.kode_bahan) ?? 0) > 0,
    );

    // Filter V-04 by status & produk if requested
    const produkBatch = allBatches.filter((b) => {
      if (
        query?.status &&
        query.status !== 'semua' &&
        b.status.toLowerCase() !== query.status.toLowerCase()
      ) {
        return false;
      }
      if (
        query?.produk &&
        query.produk !== 'semua' &&
        b.kode_produk.toLowerCase() !== query.produk.toLowerCase()
      ) {
        return false;
      }
      return true;
    });

    // Collect V-05 warnings from all modules
    const allPerlengkapan = (await this.perlengkapanService.getMonitoring())
      .items;
    const stokMenipis = [
      ...bahanBaku
        .filter((i) => i.status !== 'Aman')
        .map((i) => ({ jenis: 'Bahan baku', ...i })),
      ...kemasan
        .filter((i) => i.status !== 'Aman')
        .map((i) => ({ jenis: 'Kemasan', ...i })),
      ...label
        .filter((i) => i.status !== 'Aman')
        .map((i) => ({ jenis: 'Label', ...i })),
      ...allPerlengkapan
        .filter((i) => i.status !== 'Aman')
        .map((i) => ({
          jenis: 'Perlengkapan',
          kode: i.kode_perlengkapan,
          nama: i.nama_perlengkapan,
          satuan: i.satuan,
          sisa: i.sisa,
          stok_minimum: i.stok_minimum,
          status: i.status,
        })),
    ];

    const batchExpired = allBatches.filter((b) => b.status === 'Expired');
    const batchMendekatiExpired = allBatches.filter(
      (b) => b.status === 'Mendekati expired',
    );
    const distribusiBatch = {
      aman: allBatches.filter((b) => b.status === 'Aman').length,
      mendekatiExpired: batchMendekatiExpired.length,
      expired: batchExpired.length,
      habis: allBatches.filter((b) => b.status === 'Habis').length,
    };

    const notifications = this.buildNotifications(
      batchExpired,
      batchMendekatiExpired,
      stokMenipis,
      bahanExpiryWarnings,
    );

    const daftarProduk = Array.from(
      new Map(allBatches.map((b) => [b.kode_produk, b.nama_produk])).entries(),
    ).map(([kode_produk, nama_produk]) => ({ kode_produk, nama_produk }));

    return {
      meta: {
        mode: this.prisma.useDemoMode ? 'demo' : 'database',
        referenceDate,
        warningDays,
      },
      ringkasan: {
        totalItemStokMenipis: stokMenipis.length,
        totalBatchAktif: allBatches.filter((b) => b.sisa > 0).length,
        totalBatchMendekatiExpired: batchMendekatiExpired.length,
        totalBatchExpired: batchExpired.length,
        totalSisaProduk: allBatches.reduce((acc, b) => acc + b.sisa, 0),
        totalNotifikasi: notifications.length,
        distribusiBatch,
      },
      bahanBaku,
      kemasan,
      label,
      perlengkapan: perlengkapanRes.items,
      produkBatch,
      daftarProduk,
      peringatan: {
        batchExpired,
        batchMendekatiExpired,
        stokMenipis,
        bahanMendekatiKedaluwarsa: bahanExpiryWarnings,
      },
      notifications,
    };
  }

  /**
   * E-05: In-app notifications endpoint
   */
  async getNotifications(query?: DashboardQuery) {
    const dashboard = await this.getDashboard(query);
    const items = dashboard.notifications;
    const kritis = items.filter((n) => n.level === 'kritis').length;

    return {
      meta: dashboard.meta,
      total: items.length,
      kritis,
      peringatan: items.length - kritis,
      items,
    };
  }

  private buildNotifications(
    batchExpired: BatchSummaryRow[],
    batchMendekatiExpired: BatchSummaryRow[],
    stokMenipis: Array<{
      jenis: string;
      kode: string;
      nama: string;
      sisa: number;
      stok_minimum: number;
      satuan: string;
      status: StockStatus;
    }>,
    bahanExpiryWarnings: BahanExpiryWarning[],
  ): InAppNotification[] {
    const list: InAppNotification[] = [];

    for (const b of batchExpired) {
      list.push({
        id: `batch-exp-${b.kode_batch}`,
        level: 'kritis',
        kategori: 'batch_expired',
        judul: `Batch ${b.kode_batch} sudah expired`,
        pesan: `${b.nama_produk} masih tersisa ${b.sisa} pcs dan melewati tanggal expired (${b.tanggal_expired}).`,
        targetPath: '/#stok-utama',
        tanggal: b.tanggal_expired,
      });
    }

    for (const b of batchMendekatiExpired) {
      list.push({
        id: `batch-near-${b.kode_batch}`,
        level: 'peringatan',
        kategori: 'batch_mendekati_expired',
        judul: `Batch ${b.kode_batch} mendekati expired`,
        pesan: `${b.nama_produk} tersisa ${b.sisa} pcs, kedaluwarsa dalam ${b.sisa_hari} hari (${b.tanggal_expired}). Utamakan keluar (FEFO).`,
        targetPath: '/#stok-utama',
        tanggal: b.tanggal_expired,
      });
    }

    for (const item of stokMenipis) {
      const habis = item.status === 'Habis';
      const jenisSlug = item.jenis.toLowerCase().replace(/\s+/g, '-');
      list.push({
        id: `stok-low-${jenisSlug}-${item.kode}`,
        level: habis ? 'kritis' : 'peringatan',
        kategori: 'stok_menipis',
        judul: `Stok ${item.nama} ${habis ? 'habis' : 'menipis'}`,
        pesan: habis
          ? `${item.jenis}: stok saat ini 0 ${item.satuan}. Segera lakukan pengadaan.`
          : `${item.jenis}: sisa ${item.sisa} ${item.satuan} (batas minimum ${item.stok_minimum} ${item.satuan}).`,
        targetPath:
          item.jenis === 'Perlengkapan' ? '/perlengkapan' : '/#stok-utama',
      });
    }

    for (const bahan of bahanExpiryWarnings) {
      list.push({
        id: `bahan-exp-${bahan.id_masuk}`,
        level: bahan.status === 'Expired' ? 'kritis' : 'peringatan',
        kategori: 'bahan_kedaluwarsa',
        judul: `Bahan ${bahan.nama_bahan} ${bahan.status.toLowerCase()}`,
        pesan:
          bahan.sisa_hari < 0
            ? `Penerimaan ${bahan.jumlah} ${bahan.satuan} sudah lewat kedaluwarsa (${bahan.tanggal_kedaluwarsa}).`
            : `Penerimaan ${bahan.jumlah} ${bahan.satuan} kedaluwarsa dalam ${bahan.sisa_hari} hari (${bahan.tanggal_kedaluwarsa}).`,
        targetPath: '/#stok-utama',
        tanggal: bahan.tanggal_kedaluwarsa,
      });
    }

    return list;
  }

  private async getBahanSummary(
    referenceDate: string,
  ): Promise<MaterialSummaryRow[]> {
    const round2 = (v: number) => Math.round(v * 100) / 100;
    const calcExpiredQty = (
      lots: Array<{
        id: number;
        tanggal: string;
        tgl_kedaluwarsa: string | null;
        jumlah: number;
      }>,
      consumedNet: number,
    ) => {
      const sorted = [...lots].sort((a, b) => {
        const expA = a.tgl_kedaluwarsa ?? '9999-12-31';
        const expB = b.tgl_kedaluwarsa ?? '9999-12-31';
        if (expA !== expB) return expA.localeCompare(expB);
        if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
        return a.id - b.id;
      });
      let remaining = Math.max(0, round2(consumedNet));
      let expiredQty = 0;
      for (const lot of sorted) {
        const used = Math.min(lot.jumlah, remaining);
        remaining = round2(remaining - used);
        const perkiraanSisa = round2(lot.jumlah - used);
        if (!lot.tgl_kedaluwarsa || perkiraanSisa <= 0) continue;
        if (calculateDaysRemaining(lot.tgl_kedaluwarsa, referenceDate) <= 0) {
          expiredQty = round2(expiredQty + perkiraanSisa);
        }
      }
      return expiredQty;
    };

    if (this.prisma.useDemoMode) {
      return this.demo.masterBahan.map((m) => {
        const masukRows = this.demo.bahanMasuk.filter(
          (r) => r.kode_bahan === m.kode_bahan,
        );
        const masuk = masukRows.reduce((a, b) => a + b.jumlah, 0);
        const pemakaian = this.demo.pemakaianMaterial.filter(
          (p) => p.jenis === 'bahan' && p.kode_material === m.kode_bahan,
        );
        const terpakai = pemakaian.reduce((a, b) => a + b.jumlah_terpakai, 0);
        const rusak = pemakaian.reduce((a, b) => a + b.jumlah_rusak, 0);
        const penyesuaian = this.demo.penyesuaianStok
          .filter(
            (s) => s.jenis_item === 'bahan' && s.kode_item === m.kode_bahan,
          )
          .reduce((a, b) => a + b.selisih, 0);
        const sisa = calculateStockBalance({
          totalMasuk: masuk,
          totalTerpakai: terpakai,
          totalRusak: rusak,
          totalPenyesuaian: penyesuaian,
        });
        const expiredQty = calcExpiredQty(
          masukRows.map((r) => ({
            id: r.id,
            tanggal: r.tanggal,
            tgl_kedaluwarsa: r.tgl_kedaluwarsa ?? null,
            jumlah: r.jumlah,
          })),
          terpakai + rusak - penyesuaian,
        );
        const stokLayakPakai = Math.max(0, round2(sisa - expiredQty));
        return {
          kode: m.kode_bahan,
          nama: m.nama_bahan,
          satuan: m.satuan,
          total_masuk: masuk,
          total_terpakai: terpakai,
          total_rusak: rusak,
          total_penyesuaian: penyesuaian,
          sisa,
          stok_minimum: m.stok_minimum,
          status: getStockStatus(stokLayakPakai, m.stok_minimum),
        };
      });
    }

    const [masters, masukLots, pemakaianRows, penyesuaianRows] =
      await Promise.all([
        this.prisma.masterBahan.findMany({
          where: { deleted_at: null },
          orderBy: { kode_bahan: 'asc' },
        }),
        this.prisma.bahanMasuk.findMany({
          where: { deleted_at: null },
          select: {
            id: true,
            kode_bahan: true,
            tanggal: true,
            tgl_kedaluwarsa: true,
            jumlah: true,
          },
        }),
        this.prisma.pemakaianMaterialBatch.groupBy({
          by: ['kode_material'],
          where: { jenis: JenisMaterial.bahan, deleted_at: null },
          _sum: { jumlah_terpakai: true, jumlah_rusak: true },
        }),
        this.prisma.penyesuaianStok.groupBy({
          by: ['kode_item'],
          where: { jenis_item: JenisMaterial.bahan, deleted_at: null },
          _sum: { selisih: true },
        }),
      ]);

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
      const lots = masukLots.filter((r) => r.kode_bahan === m.kode_bahan);
      const masuk = lots.reduce((a, r) => a + Number(r.jumlah), 0);
      const usage = pemakaianMap.get(m.kode_bahan) ?? { terpakai: 0, rusak: 0 };
      const penyesuaian = penyesuaianMap.get(m.kode_bahan) ?? 0;
      const stokMin = Number(m.stok_minimum);
      const sisa = calculateStockBalance({
        totalMasuk: masuk,
        totalTerpakai: usage.terpakai,
        totalRusak: usage.rusak,
        totalPenyesuaian: penyesuaian,
      });
      const expiredQty = calcExpiredQty(
        lots.map((r) => ({
          id: r.id,
          tanggal: r.tanggal.toISOString().slice(0, 10),
          tgl_kedaluwarsa: r.tgl_kedaluwarsa
            ? r.tgl_kedaluwarsa.toISOString().slice(0, 10)
            : null,
          jumlah: Number(r.jumlah),
        })),
        usage.terpakai + usage.rusak - penyesuaian,
      );
      const stokLayakPakai = Math.max(0, round2(sisa - expiredQty));
      return {
        kode: m.kode_bahan,
        nama: m.nama_bahan,
        satuan: m.satuan,
        total_masuk: masuk,
        total_terpakai: usage.terpakai,
        total_rusak: usage.rusak,
        total_penyesuaian: penyesuaian,
        sisa,
        stok_minimum: stokMin,
        status: getStockStatus(stokLayakPakai, stokMin),
      };
    });
  }

  private async getKemasanSummary(): Promise<MaterialSummaryRow[]> {
    if (this.prisma.useDemoMode) {
      return this.demo.masterKemasan.map((m) => {
        const masuk = this.demo.kemasanMasuk
          .filter((r) => r.kode_kemasan === m.kode_kemasan)
          .reduce((a, b) => a + b.jumlah, 0);
        const pemakaian = this.demo.pemakaianMaterial.filter(
          (p) => p.jenis === 'kemasan' && p.kode_material === m.kode_kemasan,
        );
        const terpakai = pemakaian.reduce((a, b) => a + b.jumlah_terpakai, 0);
        const rusak = pemakaian.reduce((a, b) => a + b.jumlah_rusak, 0);
        const penyesuaian = this.demo.penyesuaianStok
          .filter(
            (s) => s.jenis_item === 'kemasan' && s.kode_item === m.kode_kemasan,
          )
          .reduce((a, b) => a + b.selisih, 0);
        const sisa = calculateStockBalance({
          totalMasuk: masuk,
          totalTerpakai: terpakai,
          totalRusak: rusak,
          totalPenyesuaian: penyesuaian,
        });
        return {
          kode: m.kode_kemasan,
          nama: m.nama_ukuran,
          satuan: m.satuan,
          total_masuk: masuk,
          total_terpakai: terpakai,
          total_rusak: rusak,
          total_penyesuaian: penyesuaian,
          sisa,
          stok_minimum: m.stok_minimum,
          status: getStockStatus(sisa, m.stok_minimum),
        };
      });
    }

    const [masters, masukRows, pemakaianRows, penyesuaianRows] =
      await Promise.all([
        this.prisma.masterKemasan.findMany({
          where: { deleted_at: null },
          orderBy: { kode_kemasan: 'asc' },
        }),
        this.prisma.kemasanMasuk.groupBy({
          by: ['kode_kemasan'],
          where: { deleted_at: null },
          _sum: { jumlah: true },
        }),
        this.prisma.pemakaianMaterialBatch.groupBy({
          by: ['kode_material'],
          where: { jenis: JenisMaterial.kemasan, deleted_at: null },
          _sum: { jumlah_terpakai: true, jumlah_rusak: true },
        }),
        this.prisma.penyesuaianStok.groupBy({
          by: ['kode_item'],
          where: { jenis_item: JenisMaterial.kemasan, deleted_at: null },
          _sum: { selisih: true },
        }),
      ]);

    const masukMap = new Map(
      masukRows.map((r) => [r.kode_kemasan, Number(r._sum.jumlah ?? 0)]),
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
      const masuk = masukMap.get(m.kode_kemasan) ?? 0;
      const usage = pemakaianMap.get(m.kode_kemasan) ?? {
        terpakai: 0,
        rusak: 0,
      };
      const penyesuaian = penyesuaianMap.get(m.kode_kemasan) ?? 0;
      const stokMin = Number(m.stok_minimum);
      const sisa = calculateStockBalance({
        totalMasuk: masuk,
        totalTerpakai: usage.terpakai,
        totalRusak: usage.rusak,
        totalPenyesuaian: penyesuaian,
      });
      return {
        kode: m.kode_kemasan,
        nama: m.nama_ukuran,
        satuan: m.satuan,
        total_masuk: masuk,
        total_terpakai: usage.terpakai,
        total_rusak: usage.rusak,
        total_penyesuaian: penyesuaian,
        sisa,
        stok_minimum: stokMin,
        status: getStockStatus(sisa, stokMin),
      };
    });
  }

  private async getLabelSummary(): Promise<MaterialSummaryRow[]> {
    if (this.prisma.useDemoMode) {
      return this.demo.masterLabel.map((m) => {
        const masuk = this.demo.labelMasuk
          .filter((r) => r.kode_label === m.kode_label)
          .reduce((a, b) => a + b.jumlah, 0);
        const pemakaian = this.demo.pemakaianMaterial.filter(
          (p) => p.jenis === 'label' && p.kode_material === m.kode_label,
        );
        const terpakai = pemakaian.reduce((a, b) => a + b.jumlah_terpakai, 0);
        const rusak = pemakaian.reduce((a, b) => a + b.jumlah_rusak, 0);
        const penyesuaian = this.demo.penyesuaianStok
          .filter(
            (s) => s.jenis_item === 'label' && s.kode_item === m.kode_label,
          )
          .reduce((a, b) => a + b.selisih, 0);
        const sisa = calculateStockBalance({
          totalMasuk: masuk,
          totalTerpakai: terpakai,
          totalRusak: rusak,
          totalPenyesuaian: penyesuaian,
        });
        return {
          kode: m.kode_label,
          nama: m.nama_varian,
          ukuran: m.ukuran,
          satuan: 'pcs',
          total_masuk: masuk,
          total_terpakai: terpakai,
          total_rusak: rusak,
          total_penyesuaian: penyesuaian,
          sisa,
          stok_minimum: m.stok_minimum,
          status: getStockStatus(sisa, m.stok_minimum),
        };
      });
    }

    const [masters, masukRows, pemakaianRows, penyesuaianRows] =
      await Promise.all([
        this.prisma.masterLabel.findMany({ where: { deleted_at: null }, orderBy: { kode_label: 'asc' } }),
        this.prisma.labelMasuk.groupBy({
          by: ['kode_label'],
          where: { deleted_at: null },
          _sum: { jumlah: true },
        }),
        this.prisma.pemakaianMaterialBatch.groupBy({
          by: ['kode_material'],
          where: { jenis: JenisMaterial.label, deleted_at: null },
          _sum: { jumlah_terpakai: true, jumlah_rusak: true },
        }),
        this.prisma.penyesuaianStok.groupBy({
          by: ['kode_item'],
          where: { jenis_item: JenisMaterial.label, deleted_at: null },
          _sum: { selisih: true },
        }),
      ]);

    const masukMap = new Map(
      masukRows.map((r) => [r.kode_label, Number(r._sum.jumlah ?? 0)]),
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
      const masuk = masukMap.get(m.kode_label) ?? 0;
      const usage = pemakaianMap.get(m.kode_label) ?? { terpakai: 0, rusak: 0 };
      const penyesuaian = penyesuaianMap.get(m.kode_label) ?? 0;
      const stokMin = Number(m.stok_minimum);
      const sisa = calculateStockBalance({
        totalMasuk: masuk,
        totalTerpakai: usage.terpakai,
        totalRusak: usage.rusak,
        totalPenyesuaian: penyesuaian,
      });
      return {
        kode: m.kode_label,
        nama: m.nama_varian,
        ukuran: m.ukuran,
        satuan: 'pcs',
        total_masuk: masuk,
        total_terpakai: usage.terpakai,
        total_rusak: usage.rusak,
        total_penyesuaian: penyesuaian,
        sisa,
        stok_minimum: stokMin,
        status: getStockStatus(sisa, stokMin),
      };
    });
  }

  private async getBatchSummary(
    warningDays: number,
    referenceDate: string,
  ): Promise<BatchSummaryRow[]> {
    if (this.prisma.useDemoMode) {
      const mapped = this.demo.batches.map((b) => {
        const sisa = Math.max(0, b.jumlah_diproduksi - b.jumlah_keluar);
        const { status, sisaHari } = calculateBatchStatus(
          sisa,
          b.tanggal_expired,
          warningDays,
          referenceDate,
        );
        return {
          kode_batch: b.kode_batch,
          tanggal_produksi: b.tanggal_produksi,
          kode_produk: b.kode_produk,
          nama_produk: b.nama_produk,
          jumlah_diproduksi: b.jumlah_diproduksi,
          jumlah_reject: b.jumlah_reject,
          jumlah_keluar: b.jumlah_keluar,
          sisa,
          tanggal_expired: b.tanggal_expired,
          sisa_hari: sisaHari,
          status,
          pelaksana: b.pelaksana,
        };
      });
      return sortBatchesFefo(mapped);
    }

    const batches = await this.prisma.batchProduksi.findMany({
      where: { deleted_at: null },
      include: { produk: true, keluar: { where: { deleted_at: null } } },
    });

    const mapped = batches.map((b) => {
      const jumlahKeluar = b.keluar.reduce((acc, k) => acc + k.jumlah, 0);
      const sisa = Math.max(0, b.jumlah_diproduksi - jumlahKeluar);
      const expStr = b.tanggal_expired.toISOString().slice(0, 10);
      const { status, sisaHari } = calculateBatchStatus(
        sisa,
        expStr,
        warningDays,
        referenceDate,
      );
      return {
        kode_batch: b.kode_batch,
        tanggal_produksi: b.tanggal_produksi.toISOString().slice(0, 10),
        kode_produk: b.kode_produk,
        nama_produk: b.produk.nama_produk,
        jumlah_diproduksi: b.jumlah_diproduksi,
        jumlah_reject: b.jumlah_reject,
        jumlah_keluar: jumlahKeluar,
        sisa,
        tanggal_expired: expStr,
        sisa_hari: sisaHari,
        status,
        pelaksana: b.pelaksana,
      };
    });

    return sortBatchesFefo(mapped);
  }

  private async getBahanExpiryWarnings(
    warningDays: number,
    referenceDate: string,
  ): Promise<BahanExpiryWarning[]> {
    const round2 = (v: number) => Math.round(v * 100) / 100;

    if (this.prisma.useDemoMode) {
      const warnings: BahanExpiryWarning[] = [];
      for (const master of this.demo.masterBahan) {
        const masukRows = this.demo.bahanMasuk
          .filter((r) => r.kode_bahan === master.kode_bahan)
          .sort((a, b) => {
            const expA = a.tgl_kedaluwarsa ?? '9999-12-31';
            const expB = b.tgl_kedaluwarsa ?? '9999-12-31';
            if (expA !== expB) return expA.localeCompare(expB);
            if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
            return a.id - b.id;
          });
        const pemakaian = this.demo.pemakaianMaterial.filter(
          (p) => p.jenis === 'bahan' && p.kode_material === master.kode_bahan,
        );
        const terpakai = pemakaian.reduce((a, p) => a + p.jumlah_terpakai, 0);
        const rusak = pemakaian.reduce((a, p) => a + p.jumlah_rusak, 0);
        const penyesuaian = this.demo.penyesuaianStok
          .filter(
            (s) => s.jenis_item === 'bahan' && s.kode_item === master.kode_bahan,
          )
          .reduce((a, s) => a + s.selisih, 0);
        let remaining = Math.max(0, round2(terpakai + rusak - penyesuaian));

        for (const row of masukRows) {
          const used = Math.min(row.jumlah, remaining);
          remaining = round2(remaining - used);
          const perkiraanSisa = round2(row.jumlah - used);
          if (!row.tgl_kedaluwarsa || perkiraanSisa <= 0) continue;
          const sisaHari = calculateDaysRemaining(
            row.tgl_kedaluwarsa,
            referenceDate,
          );
          if (sisaHari <= warningDays) {
            warnings.push({
              id_masuk: row.id,
              kode_bahan: row.kode_bahan,
              nama_bahan: master.nama_bahan,
              tanggal_kedaluwarsa: row.tgl_kedaluwarsa,
              sisa_hari: sisaHari,
              jumlah: perkiraanSisa,
              satuan: master.satuan,
              status: sisaHari <= 0 ? 'Expired' : 'Mendekati kedaluwarsa',
            });
          }
        }
      }
      return warnings.sort((a, b) => a.sisa_hari - b.sisa_hari);
    }

    const [masters, rows, pemakaianRows, penyesuaianRows] = await Promise.all([
      this.prisma.masterBahan.findMany({ where: { deleted_at: null } }),
      this.prisma.bahanMasuk.findMany({
        where: {
          deleted_at: null,
          masterbahan: { deleted_at: null },
        },
        include: { masterbahan: true },
        orderBy: [{ tanggal: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.pemakaianMaterialBatch.groupBy({
        by: ['kode_material'],
        where: { jenis: JenisMaterial.bahan, deleted_at: null },
        _sum: { jumlah_terpakai: true, jumlah_rusak: true },
      }),
      this.prisma.penyesuaianStok.groupBy({
        by: ['kode_item'],
        where: { jenis_item: JenisMaterial.bahan, deleted_at: null },
        _sum: { selisih: true },
      }),
    ]);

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

    const warnings: BahanExpiryWarning[] = [];
    for (const master of masters) {
      const masukRows = rows
        .filter((r) => r.kode_bahan === master.kode_bahan)
        .sort((a, b) => {
          const expA = a.tgl_kedaluwarsa
            ? a.tgl_kedaluwarsa.toISOString().slice(0, 10)
            : '9999-12-31';
          const expB = b.tgl_kedaluwarsa
            ? b.tgl_kedaluwarsa.toISOString().slice(0, 10)
            : '9999-12-31';
          if (expA !== expB) return expA.localeCompare(expB);
          const tglA = a.tanggal.toISOString().slice(0, 10);
          const tglB = b.tanggal.toISOString().slice(0, 10);
          if (tglA !== tglB) return tglA.localeCompare(tglB);
          return a.id - b.id;
        });

      const usage = pemakaianMap.get(master.kode_bahan) ?? {
        terpakai: 0,
        rusak: 0,
      };
      const penyesuaian = penyesuaianMap.get(master.kode_bahan) ?? 0;
      let remaining = Math.max(
        0,
        round2(usage.terpakai + usage.rusak - penyesuaian),
      );

      for (const row of masukRows) {
        const jumlahAwal = Number(row.jumlah);
        const used = Math.min(jumlahAwal, remaining);
        remaining = round2(remaining - used);
        const perkiraanSisa = round2(jumlahAwal - used);
        if (!row.tgl_kedaluwarsa || perkiraanSisa <= 0) continue;
        const expStr = row.tgl_kedaluwarsa.toISOString().slice(0, 10);
        const sisaHari = calculateDaysRemaining(expStr, referenceDate);
        if (sisaHari <= warningDays) {
          warnings.push({
            id_masuk: row.id,
            kode_bahan: row.kode_bahan,
            nama_bahan: row.masterbahan.nama_bahan,
            tanggal_kedaluwarsa: expStr,
            sisa_hari: sisaHari,
            jumlah: perkiraanSisa,
            satuan: row.masterbahan.satuan,
            status: sisaHari <= 0 ? 'Expired' : 'Mendekati kedaluwarsa',
          });
        }
      }
    }
    return warnings.sort((a, b) => a.sisa_hari - b.sisa_hari);
  }
}