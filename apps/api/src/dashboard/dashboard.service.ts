import { Injectable } from '@nestjs/common';
import { JenisMaterial } from '@prisma/client';
import { gramDariNama } from '@cookies/shared';
import { PrismaService } from '../prisma/prisma.service';
import { DemoStore } from '../common/demo-store';
import { PerlengkapanService } from '../perlengkapan/perlengkapan.service';
import {
  allocateFefoLots,
  extractBahanLogOrder,
} from '../common/fefo-allocation';
import {
  BatchStatus,
  calculateBatchStatus,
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
  hasil_kemasan?: Array<{
    id: number;
    kode_produk: string;
    nama_produk: string;
    jumlah_kemasan: number;
    jumlah_keluar: number;
    sisa: number;
  }>;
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
      if (query?.produk && query.produk !== 'semua') {
        const qProd = query.produk.toLowerCase();
        const matchesInduk = b.kode_produk.toLowerCase() === qProd;
        const matchesVarian = (b.hasil_kemasan ?? []).some(
          (h) => h.kode_produk.toLowerCase() === qProd,
        );
        if (!matchesInduk && !matchesVarian) {
          return false;
        }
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

    const produkMap = new Map<string, string>();
    for (const b of allBatches) {
      if (b.hasil_kemasan && b.hasil_kemasan.length > 0) {
        for (const h of b.hasil_kemasan) {
          produkMap.set(h.kode_produk, h.nama_produk);
        }
      } else {
        produkMap.set(b.kode_produk, b.nama_produk);
      }
    }
    const daftarProduk = Array.from(produkMap.entries())
      .map(([kode_produk, nama_produk]) => ({ kode_produk, nama_produk }))
      .sort((a, b) => {
        const ga = gramDariNama(a.nama_produk) ?? Number.MAX_SAFE_INTEGER;
        const gb = gramDariNama(b.nama_produk) ?? Number.MAX_SAFE_INTEGER;
        if (ga !== gb) return ga - gb;
        return a.nama_produk.localeCompare(b.nama_produk, 'id');
      });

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

    const formatBatchProdukLabel = (b: BatchSummaryRow) => {
      if (b.hasil_kemasan && b.hasil_kemasan.length > 1) {
        const sisaVarian = b.hasil_kemasan.filter((h) => h.sisa > 0);
        if (sisaVarian.length > 0) {
          return sisaVarian
            .map((h) => `${h.nama_produk} (${h.sisa})`)
            .join(', ');
        }
      }
      return b.nama_produk;
    };

    for (const b of batchExpired) {
      list.push({
        id: `batch-exp-${b.kode_batch}`,
        level: 'kritis',
        kategori: 'batch_expired',
        judul: `Batch ${b.kode_batch} sudah kedaluwarsa`,
        pesan: `${formatBatchProdukLabel(b)} masih tersisa ${b.sisa} ${b.hasil_kemasan?.length ? 'kemasan' : 'pcs'} dan melewati tanggal kedaluwarsa (${b.tanggal_expired}).`,
        targetPath: '/#stok-utama',
        tanggal: b.tanggal_expired,
      });
    }

    for (const b of batchMendekatiExpired) {
      list.push({
        id: `batch-near-${b.kode_batch}`,
        level: 'peringatan',
        kategori: 'batch_mendekati_expired',
        judul: `Batch ${b.kode_batch} mendekati kedaluwarsa`,
        pesan: `${formatBatchProdukLabel(b)} tersisa ${b.sisa} ${b.hasil_kemasan?.length ? 'kemasan' : 'pcs'}, kedaluwarsa dalam ${b.sisa_hari} hari (${b.tanggal_expired}). Utamakan keluar (FEFO).`,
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
        judul: `Bahan ${bahan.nama_bahan} ${bahan.status === 'Expired' ? 'kedaluwarsa' : 'mendekati kedaluwarsa'}`,
        pesan:
          bahan.sisa_hari <= 0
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

    if (this.prisma.useDemoMode) {
      return this.demo.masterBahan.map((m) => {
        const masukRows = this.demo.bahanMasuk.filter(
          (r) => r.kode_bahan === m.kode_bahan,
        );
        const masuk = masukRows.reduce((a, b) => a + b.jumlah, 0);
        const pemakaian = this.demo.pemakaianMaterial.filter(
          (p) => p.jenis === 'bahan' && p.kode_material === m.kode_bahan,
        );
        const penyesuaianRows = this.demo.penyesuaianStok.filter(
          (s) => s.jenis_item === 'bahan' && s.kode_item === m.kode_bahan,
        );
        const terpakai = pemakaian.reduce((a, b) => a + b.jumlah_terpakai, 0);
        const rusak = pemakaian.reduce((a, b) => a + b.jumlah_rusak, 0);
        const penyesuaian = penyesuaianRows.reduce((a, b) => a + b.selisih, 0);
        const sisa = calculateStockBalance({
          totalMasuk: masuk,
          totalTerpakai: terpakai,
          totalRusak: rusak,
          totalPenyesuaian: penyesuaian,
        });
        const lots = allocateFefoLots({
          masukList: masukRows.map((r) => ({
            id: r.id,
            tanggal: r.tanggal,
            jumlah: r.jumlah,
            tgl_kedaluwarsa: r.tgl_kedaluwarsa ?? null,
          })),
          pemakaianList: pemakaian.map((p) => {
            const batch = this.demo.batches.find(
              (b) => b.kode_batch === p.kode_batch,
            );
            return {
              id: p.id,
              tanggal: batch?.tanggal_produksi ?? referenceDate,
              id_bahan_masuk: p.id_bahan_masuk ?? null,
              jumlah_terpakai: p.jumlah_terpakai,
              jumlah_rusak: p.jumlah_rusak,
            };
          }),
          penyesuaianList: penyesuaianRows.map((s) => ({
            id: s.id,
            tanggal: s.tanggal,
            selisih: s.selisih,
            alasan: s.alasan,
          })),
          referenceDate,
        });
        const expiredQty = round2(
          lots
            .filter(
              (l) => l.perkiraan_sisa > 0 && l.expiry_status === 'kedaluwarsa',
            )
            .reduce((a, l) => a + l.perkiraan_sisa, 0),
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

    const [masters, masukLots, pemakaianRows, penyesuaianRows, logRows] =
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
        this.prisma.pemakaianMaterialBatch.findMany({
          where: { jenis: JenisMaterial.bahan, deleted_at: null },
          select: {
            id: true,
            kode_material: true,
            id_bahan_masuk: true,
            jumlah_terpakai: true,
            jumlah_rusak: true,
            batch: { select: { tanggal_produksi: true } },
          },
        }),
        this.prisma.penyesuaianStok.findMany({
          where: { jenis_item: JenisMaterial.bahan, deleted_at: null },
          select: {
            id: true,
            kode_item: true,
            tanggal: true,
            selisih: true,
            alasan: true,
          },
        }),
        this.prisma.logAktivitas.findMany({
          where: { aksi: { in: ['CATAT_BAHAN_MASUK', 'PENYESUAIAN_STOK'] } },
          select: { id: true, waktu: true, aksi: true, data_baru: true },
          orderBy: { id: 'asc' },
        }),
      ]);

    const logOrder = extractBahanLogOrder(logRows);

    return masters.map((m) => {
      const lots = masukLots.filter((r) => r.kode_bahan === m.kode_bahan);
      const pemakaian = pemakaianRows.filter(
        (p) => p.kode_material === m.kode_bahan,
      );
      const penyesuaianItems = penyesuaianRows.filter(
        (s) => s.kode_item === m.kode_bahan,
      );
      const masuk = lots.reduce((a, r) => a + Number(r.jumlah), 0);
      const terpakai = pemakaian.reduce(
        (a, p) => a + Number(p.jumlah_terpakai),
        0,
      );
      const rusak = pemakaian.reduce((a, p) => a + Number(p.jumlah_rusak), 0);
      const penyesuaian = penyesuaianItems.reduce(
        (a, s) => a + Number(s.selisih),
        0,
      );
      const stokMin = Number(m.stok_minimum);
      const sisa = calculateStockBalance({
        totalMasuk: masuk,
        totalTerpakai: terpakai,
        totalRusak: rusak,
        totalPenyesuaian: penyesuaian,
      });
      const fefoLots = allocateFefoLots({
        masukList: lots.map((r) => ({
          id: r.id,
          tanggal: r.tanggal.toISOString().slice(0, 10),
          jumlah: Number(r.jumlah),
          tgl_kedaluwarsa: r.tgl_kedaluwarsa
            ? r.tgl_kedaluwarsa.toISOString().slice(0, 10)
            : null,
          orderKey: logOrder.masukOrder.get(r.id),
        })),
        pemakaianList: pemakaian.map((p) => ({
          id: p.id,
          tanggal: p.batch.tanggal_produksi.toISOString().slice(0, 10),
          id_bahan_masuk: p.id_bahan_masuk,
          jumlah_terpakai: Number(p.jumlah_terpakai),
          jumlah_rusak: Number(p.jumlah_rusak),
        })),
        penyesuaianList: penyesuaianItems.map((s) => ({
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
        referenceDate,
      });
      const expiredQty = round2(
        fefoLots
          .filter(
            (l) => l.perkiraan_sisa > 0 && l.expiry_status === 'kedaluwarsa',
          )
          .reduce((a, l) => a + l.perkiraan_sisa, 0),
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
        hasil_kemasan: (b.hasil_kemasan ?? [])
          .map((h) => {
            const keluarVarian = (h.keluar ?? []).reduce((a, k) => a + k.jumlah, 0);
            return {
              id: h.id,
              kode_produk: h.kode_produk,
              nama_produk: h.produk?.nama_produk ?? h.kode_produk,
              jumlah_kemasan: h.jumlah_kemasan,
              jumlah_keluar: keluarVarian,
              sisa: Math.max(0, h.jumlah_kemasan - keluarVarian),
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
      };
    });

    return sortBatchesFefo(mapped);
  }

  private async getBahanExpiryWarnings(
    warningDays: number,
    referenceDate: string,
  ): Promise<BahanExpiryWarning[]> {
    if (this.prisma.useDemoMode) {
      const warnings: BahanExpiryWarning[] = [];
      for (const master of this.demo.masterBahan) {
        const masukRows = this.demo.bahanMasuk.filter(
          (r) => r.kode_bahan === master.kode_bahan,
        );
        const pemakaian = this.demo.pemakaianMaterial.filter(
          (p) => p.jenis === 'bahan' && p.kode_material === master.kode_bahan,
        );
        const penyesuaian = this.demo.penyesuaianStok.filter(
          (s) => s.jenis_item === 'bahan' && s.kode_item === master.kode_bahan,
        );
        const fefoLots = allocateFefoLots({
          masukList: masukRows.map((r) => ({
            id: r.id,
            tanggal: r.tanggal,
            jumlah: r.jumlah,
            tgl_kedaluwarsa: r.tgl_kedaluwarsa ?? null,
          })),
          pemakaianList: pemakaian.map((p) => {
            const batch = this.demo.batches.find(
              (b) => b.kode_batch === p.kode_batch,
            );
            return {
              id: p.id,
              tanggal: batch?.tanggal_produksi ?? referenceDate,
              id_bahan_masuk: p.id_bahan_masuk ?? null,
              jumlah_terpakai: p.jumlah_terpakai,
              jumlah_rusak: p.jumlah_rusak,
            };
          }),
          penyesuaianList: penyesuaian.map((s) => ({
            id: s.id,
            tanggal: s.tanggal,
            selisih: s.selisih,
            alasan: s.alasan,
          })),
          warningDays,
          referenceDate,
        });

        for (const lot of fefoLots) {
          if (
            !lot.tgl_kedaluwarsa ||
            lot.perkiraan_sisa <= 0 ||
            lot.sisa_hari === null ||
            lot.sisa_hari > warningDays
          ) {
            continue;
          }
          warnings.push({
            id_masuk: lot.id_masuk,
            kode_bahan: master.kode_bahan,
            nama_bahan: master.nama_bahan,
            tanggal_kedaluwarsa: lot.tgl_kedaluwarsa,
            sisa_hari: lot.sisa_hari,
            jumlah: lot.perkiraan_sisa,
            satuan: master.satuan,
            status:
              lot.expiry_status === 'kedaluwarsa'
                ? 'Expired'
                : 'Mendekati kedaluwarsa',
          });
        }
      }
      return warnings.sort((a, b) => a.sisa_hari - b.sisa_hari);
    }

    const [masters, rows, pemakaianRows, penyesuaianRows, logRows] =
      await Promise.all([
        this.prisma.masterBahan.findMany({ where: { deleted_at: null } }),
        this.prisma.bahanMasuk.findMany({
          where: {
            deleted_at: null,
            masterbahan: { deleted_at: null },
          },
          include: { masterbahan: true },
          orderBy: [{ tanggal: 'asc' }, { id: 'asc' }],
        }),
        this.prisma.pemakaianMaterialBatch.findMany({
          where: { jenis: JenisMaterial.bahan, deleted_at: null },
          select: {
            id: true,
            kode_material: true,
            id_bahan_masuk: true,
            jumlah_terpakai: true,
            jumlah_rusak: true,
            batch: { select: { tanggal_produksi: true } },
          },
        }),
        this.prisma.penyesuaianStok.findMany({
          where: { jenis_item: JenisMaterial.bahan, deleted_at: null },
          select: {
            id: true,
            kode_item: true,
            tanggal: true,
            selisih: true,
            alasan: true,
          },
        }),
        this.prisma.logAktivitas.findMany({
          where: { aksi: { in: ['CATAT_BAHAN_MASUK', 'PENYESUAIAN_STOK'] } },
          select: { id: true, waktu: true, aksi: true, data_baru: true },
          orderBy: { id: 'asc' },
        }),
      ]);

    const logOrder = extractBahanLogOrder(logRows);
    const warnings: BahanExpiryWarning[] = [];

    for (const master of masters) {
      const masukRows = rows.filter((r) => r.kode_bahan === master.kode_bahan);
      const pemakaian = pemakaianRows.filter(
        (p) => p.kode_material === master.kode_bahan,
      );
      const penyesuaian = penyesuaianRows.filter(
        (s) => s.kode_item === master.kode_bahan,
      );
      const fefoLots = allocateFefoLots({
        masukList: masukRows.map((r) => ({
          id: r.id,
          tanggal: r.tanggal.toISOString().slice(0, 10),
          jumlah: Number(r.jumlah),
          tgl_kedaluwarsa: r.tgl_kedaluwarsa
            ? r.tgl_kedaluwarsa.toISOString().slice(0, 10)
            : null,
          orderKey: logOrder.masukOrder.get(r.id),
        })),
        pemakaianList: pemakaian.map((p) => ({
          id: p.id,
          tanggal: p.batch.tanggal_produksi.toISOString().slice(0, 10),
          id_bahan_masuk: p.id_bahan_masuk,
          jumlah_terpakai: Number(p.jumlah_terpakai),
          jumlah_rusak: Number(p.jumlah_rusak),
        })),
        penyesuaianList: penyesuaian.map((s) => ({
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
        warningDays,
        referenceDate,
      });

      for (const lot of fefoLots) {
        if (
          !lot.tgl_kedaluwarsa ||
          lot.perkiraan_sisa <= 0 ||
          lot.sisa_hari === null ||
          lot.sisa_hari > warningDays
        ) {
          continue;
        }
        warnings.push({
          id_masuk: lot.id_masuk,
          kode_bahan: master.kode_bahan,
          nama_bahan: master.nama_bahan,
          tanggal_kedaluwarsa: lot.tgl_kedaluwarsa,
          sisa_hari: lot.sisa_hari,
          jumlah: lot.perkiraan_sisa,
          satuan: master.satuan,
          status:
            lot.expiry_status === 'kedaluwarsa'
              ? 'Expired'
              : 'Mendekati kedaluwarsa',
        });
      }
    }
    return warnings.sort((a, b) => a.sisa_hari - b.sisa_hari);
  }
}