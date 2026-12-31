import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { gramDariNama } from '@cookies/shared';
import { DemoStore } from '../common/demo-store';
import {
  allocateFefoLots,
  extractBahanLogOrder,
} from '../common/fefo-allocation';
import {
  calculateBatchStatus,
  calculateStockBalance,
  sortBatchesFefo,
} from '../common/stock-rules';
import { PrismaService } from '../prisma/prisma.service';
import { hariIniWib } from '../common/tanggal';

type Jenis = 'bahan' | 'kemasan' | 'label' | 'perlengkapan';
const day = (d: Date | string) => (typeof d === 'string' ? d : d.toISOString()).slice(0, 10);
const n = (v: unknown) => Number(v);

interface HasilKemasanSnapshot {
  id: number;
  kode_produk: string;
  nama_produk: string;
  kode_kemasan: string | null;
  jumlah_kemasan: number;
}

function sortHasilKemasan<T extends { id: number; nama_produk: string }>(
  rows: T[],
): T[] {
  return [...rows].sort((a, b) => {
    const ga = gramDariNama(a.nama_produk) ?? Number.MAX_SAFE_INTEGER;
    const gb = gramDariNama(b.nama_produk) ?? Number.MAX_SAFE_INTEGER;
    if (ga !== gb) return ga - gb;
    const nameCmp = a.nama_produk.localeCompare(b.nama_produk, 'id');
    if (nameCmp !== 0) return nameCmp;
    return a.id - b.id;
  });
}

interface BatchRow {
  kode_batch: string; nama_produk: string; kode_produk: string; jumlah_diproduksi: number;
  jumlah_reject: number; tanggal_produksi: string; tanggal_expired: string; pelaksana: string;
  hasil_kemasan: HasilKemasanSnapshot[];
}

export interface Report {
  jenis: string;
  judul: string;
  kolom: { key: string; label: string }[];
  baris: Record<string, string | number>[];
}
export interface Filter {
  from?: string; to?: string; item?: string; kategori?: string; produk?: string;
  status?: string; tujuan?: string; kode_batch?: string; tanggal_acuan?: string;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService, private readonly demo: DemoStore) {}

  /** Satu potret data dalam bentuk seragam, dari mode demo maupun database. */
  private async snapshot() {
    if (this.prisma.useDemoMode) {
      const d = this.demo;
      const item = (jenis: Jenis, kode: string, nama: string, satuan: string, min: number) => ({ jenis, kode, nama, satuan, stok_minimum: min, deleted: false });
      return {
        items: [
          ...d.masterBahan.map((m) => item('bahan', m.kode_bahan, m.nama_bahan, m.satuan, m.stok_minimum)),
          ...d.masterKemasan.map((m) => item('kemasan', m.kode_kemasan, m.nama_ukuran, m.satuan, m.stok_minimum)),
          ...d.masterLabel.map((m) => item('label', m.kode_label, m.nama_varian, 'pcs', m.stok_minimum)),
          ...d.masterPerlengkapan.map((m) => item('perlengkapan', m.kode_perlengkapan, m.nama_perlengkapan, m.satuan, m.stok_minimum)),
        ],
        masuk: [
          ...d.bahanMasuk.map((r) => ({ jenis: 'bahan' as Jenis, kode: r.kode_bahan, tanggal: r.tanggal, jumlah: r.jumlah })),
          ...d.kemasanMasuk.map((r) => ({ jenis: 'kemasan' as Jenis, kode: r.kode_kemasan, tanggal: r.tanggal, jumlah: r.jumlah })),
          ...d.labelMasuk.map((r) => ({ jenis: 'label' as Jenis, kode: r.kode_label, tanggal: r.tanggal, jumlah: r.jumlah })),
          ...d.perlengkapanMasuk.map((r) => ({ jenis: 'perlengkapan' as Jenis, kode: r.kode_perlengkapan, tanggal: r.tanggal, jumlah: r.jumlah })),
        ],
        lot: d.bahanMasuk.map((l) => ({
          id: l.id,
          kode_bahan: l.kode_bahan,
          tanggal: l.tanggal,
          jumlah: l.jumlah,
          no_lot: l.no_lot ?? null,
          tgl_sangrai: l.tgl_sangrai ?? null,
          tgl_kedaluwarsa: l.tgl_kedaluwarsa ?? null,
        })),
        pemakaian: d.pemakaianMaterial,
        penyesuaian: d.penyesuaianStok,
        batches: d.batches.map((b) => ({
          ...b,
          hasil_kemasan: [] as HasilKemasanSnapshot[],
        })),
        keluar: d.produkKeluar.map((k) => ({
          ...k,
          id_hasil_kemasan: null as number | null,
          nama_varian: null as string | null,
        })),
        logsBahan: [] as Array<{ id: number; waktu: Date | string; aksi: string; data_baru: unknown }>,
      };
    }
    const p = this.prisma;
    const active = { where: { deleted_at: null } };
    const [mb, mk, ml, mp, ib, ik, il, ip, pem, pen, bat, kel, logsBahan] = await Promise.all([
      p.masterBahan.findMany(), p.masterKemasan.findMany(), p.masterLabel.findMany(), p.masterPerlengkapan.findMany(),
      p.bahanMasuk.findMany(active), p.kemasanMasuk.findMany(active), p.labelMasuk.findMany(active), p.perlengkapanMasuk.findMany(active),
      p.pemakaianMaterialBatch.findMany(active), p.penyesuaianStok.findMany(active),
      p.batchProduksi.findMany({
        where: { deleted_at: null },
        include: {
          produk: true,
          hasil_kemasan: {
            where: { deleted_at: null },
            include: { produk: true },
            orderBy: { id: 'asc' },
          },
        },
      }),
      p.produkKeluar.findMany({
        where: { deleted_at: null },
        include: {
          hasilKemasan: {
            include: { produk: true },
          },
        },
      }),
      p.logAktivitas.findMany({
        where: { aksi: { in: ['CATAT_BAHAN_MASUK', 'PENYESUAIAN_STOK'] } },
        select: { id: true, waktu: true, aksi: true, data_baru: true },
        orderBy: { id: 'asc' },
      }),
    ]);
    const item = (jenis: Jenis, kode: string, nama: string, satuan: string, min: unknown, deleted: boolean) => ({ jenis, kode, nama, satuan, stok_minimum: n(min), deleted });
    const masuk = (jenis: Jenis, rows: { tanggal: Date; jumlah: unknown }[], key: (r: never) => string) =>
      rows.map((r) => ({ jenis, kode: key(r as never), tanggal: day(r.tanggal), jumlah: n(r.jumlah) }));
    return {
      items: [
        ...mb.map((m) => item('bahan', m.kode_bahan, m.deleted_at ? `${m.nama_bahan} (Dihapus)` : m.nama_bahan, m.satuan, m.stok_minimum, Boolean(m.deleted_at))),
        ...mk.map((m) => item('kemasan', m.kode_kemasan, m.deleted_at ? `${m.nama_ukuran} (Dihapus)` : m.nama_ukuran, m.satuan, m.stok_minimum, Boolean(m.deleted_at))),
        ...ml.map((m) => item('label', m.kode_label, m.deleted_at ? `${m.nama_varian} (Dihapus)` : m.nama_varian, 'pcs', m.stok_minimum, Boolean(m.deleted_at))),
        ...mp.map((m) => item('perlengkapan', m.kode_perlengkapan, m.deleted_at ? `${m.nama_perlengkapan} (Dihapus)` : m.nama_perlengkapan, m.satuan, m.stok_minimum, Boolean(m.deleted_at))),
      ],
      masuk: [
        ...masuk('bahan', ib, (r: { kode_bahan: string }) => r.kode_bahan),
        ...masuk('kemasan', ik, (r: { kode_kemasan: string }) => r.kode_kemasan),
        ...masuk('label', il, (r: { kode_label: string }) => r.kode_label),
        ...masuk('perlengkapan', ip, (r: { kode_perlengkapan: string }) => r.kode_perlengkapan),
      ],
      lot: ib.map((l) => ({
        id: l.id,
        kode_bahan: l.kode_bahan,
        tanggal: day(l.tanggal),
        jumlah: n(l.jumlah),
        no_lot: l.no_lot,
        tgl_sangrai: l.tgl_sangrai && day(l.tgl_sangrai),
        tgl_kedaluwarsa: l.tgl_kedaluwarsa && day(l.tgl_kedaluwarsa),
      })),
      pemakaian: pem.map((r) => ({ ...r, jumlah_terpakai: n(r.jumlah_terpakai), jumlah_rusak: n(r.jumlah_rusak) })),
      penyesuaian: pen.map((r) => ({ ...r, tanggal: day(r.tanggal), selisih: n(r.selisih) })),
      batches: bat.map((b) => ({
        ...b,
        nama_produk: b.produk.nama_produk,
        tanggal_produksi: day(b.tanggal_produksi),
        tanggal_expired: day(b.tanggal_expired),
        hasil_kemasan: sortHasilKemasan(
          b.hasil_kemasan.map((h) => ({
            id: h.id,
            kode_produk: h.kode_produk,
            nama_produk: h.produk.nama_produk,
            kode_kemasan: h.kode_kemasan,
            jumlah_kemasan: h.jumlah_kemasan,
          })),
        ),
      })),
      keluar: kel.map((k) => ({
        ...k,
        tanggal: day(k.tanggal),
        id_hasil_kemasan: k.id_hasil_kemasan ?? null,
        nama_varian: k.hasilKemasan?.produk?.nama_produk ?? null,
      })),
      logsBahan,
    };
  }

  async build(jenis: string, f: Filter): Promise<Report> {
    if (f.from && f.to && f.from > f.to) {
      throw new BadRequestException('Tanggal awal tidak boleh melebihi tanggal akhir.');
    }
    const s = await this.snapshot();
    const formatIstilah = (text: string) =>
      text
        .replace(/\(expired\s+/gi, '(tanggal kedaluwarsa ')
        .replace(/Mendekati expired/g, 'Mendekati kedaluwarsa')
        .replace(/mendekati expired/g, 'mendekati kedaluwarsa')
        .replace(/\bExpired\b/g, 'Kedaluwarsa')
        .replace(/\bexpired\b/g, 'kedaluwarsa')
        .replace(/\bExp\b/g, 'Tanggal kedaluwarsa');
    const inRange = (t: string) => (!f.from || t >= f.from) && (!f.to || t <= f.to);
    const keluarOf = (kode: string) => s.keluar.filter((k) => k.kode_batch === kode).reduce((a, k) => a + k.jumlah, 0);
    const keluarOfVarian = (kode: string, idHasilKemasan: number) =>
      s.keluar
        .filter((k) => k.kode_batch === kode && k.id_hasil_kemasan === idHasilKemasan)
        .reduce((a, k) => a + k.jumlah, 0);
    const tglProduksi = (kode: string) => s.batches.find((b) => b.kode_batch === kode)?.tanggal_produksi ?? '';

    if (jenis === 'kartu-stok') {
      // R-A: riwayat per item. Sisa berjalan dihitung dari seluruh transaksi, lalu dipotong per periode.
      const baris: Report['baris'] = [];
      for (const i of s.items.filter((i) => (!f.kategori || i.jenis === f.kategori) && (!f.item || i.kode === f.item))) {
        const gerak = [
          ...s.masuk.filter((m) => m.jenis === i.jenis && m.kode === i.kode)
            .map((m) => ({ tanggal: m.tanggal, keterangan: 'Masuk', masuk: m.jumlah, terpakai: 0, rusak: 0, penyesuaian: 0 })),
          ...s.pemakaian.filter((p) => p.jenis === i.jenis && p.kode_material === i.kode)
            .map((p) => ({ tanggal: tglProduksi(p.kode_batch), keterangan: `Batch ${p.kode_batch}`, masuk: 0, terpakai: p.jumlah_terpakai, rusak: p.jumlah_rusak, penyesuaian: 0 })),
          ...s.penyesuaian.filter((p) => p.jenis_item === i.jenis && p.kode_item === i.kode)
            .map((p) => ({ tanggal: p.tanggal, keterangan: `Penyesuaian: ${formatIstilah(p.alasan)}`, masuk: 0, terpakai: 0, rusak: 0, penyesuaian: p.selisih })),
        ].sort((a, b) => a.tanggal.localeCompare(b.tanggal)); // stabil: pada tanggal sama, masuk lebih dulu

        if (i.deleted && gerak.length === 0) continue;

        const info = { jenis: i.jenis, kode: i.kode, nama: i.nama, satuan: i.satuan };
        let sisa = 0;
        let saldoAwalDitulis = !f.from;
        const tulisSaldoAwal = () => {
          if (saldoAwalDitulis) return;
          baris.push({ ...info, tanggal: f.from!, keterangan: 'Saldo awal', masuk: 0, terpakai: 0, rusak: 0, penyesuaian: 0, sisa });
          saldoAwalDitulis = true;
        };
        for (const g of gerak) {
          if (f.to && g.tanggal > f.to) break;
          if (inRange(g.tanggal)) tulisSaldoAwal();
          sisa = calculateStockBalance({ totalMasuk: sisa + g.masuk, totalTerpakai: g.terpakai, totalRusak: g.rusak, totalPenyesuaian: g.penyesuaian });
          if (inRange(g.tanggal)) baris.push({ ...info, ...g, sisa });
        }
        tulisSaldoAwal();
      }
      return {
        jenis, judul: 'Kartu stok', baris,
        kolom: [['tanggal', 'Tanggal'], ['jenis', 'Jenis'], ['kode', 'Kode'], ['nama', 'Nama'], ['satuan', 'Satuan'], ['keterangan', 'Keterangan'], ['masuk', 'Masuk'], ['terpakai', 'Terpakai'], ['rusak', 'Rusak'], ['penyesuaian', 'Penyesuaian'], ['sisa', 'Sisa']].map(([key, label]) => ({ key, label })),
      };
    }

    if (jenis === 'rekap-produksi') {
      const baris = s.batches
        .filter(
          (b) =>
            inRange(b.tanggal_produksi) &&
            (!f.produk ||
              b.kode_produk === f.produk ||
              b.hasil_kemasan.some((h) => h.kode_produk === f.produk)),
        )
        .map((b) => {
          const matchingHasil = f.produk
            ? b.hasil_kemasan.filter((h) => h.kode_produk === f.produk)
            : [];
          const produkLabel =
            matchingHasil.length > 0
              ? matchingHasil[0].nama_produk
              : b.hasil_kemasan.length > 1
                ? b.hasil_kemasan
                    .map((h) => `${h.nama_produk} (${h.jumlah_kemasan})`)
                    .join(', ')
                : b.nama_produk;
          const diproduksi =
            matchingHasil.length > 0
              ? matchingHasil.reduce((a, h) => a + h.jumlah_kemasan, 0)
              : b.jumlah_diproduksi;
          return {
            kode_batch: b.kode_batch,
            tanggal: b.tanggal_produksi,
            produk: produkLabel,
            diproduksi,
            reject: b.jumlah_reject,
            material: s.pemakaian
              .filter((p) => p.kode_batch === b.kode_batch)
              .map((p) => {
                const info = s.items.find(
                  (i) => i.jenis === p.jenis && i.kode === p.kode_material,
                );
                const nama = info?.nama ?? p.kode_material;
                const satuan = info?.satuan ? ` ${info.satuan}` : '';
                return `${nama} ${p.jumlah_terpakai}${satuan}`;
              })
              .join('; '),
          };
        });
      return {
        jenis, judul: 'Rekap produksi per batch', baris,
        kolom: [['kode_batch', 'Batch'], ['tanggal', 'Tanggal produksi'], ['produk', 'Produk'], ['diproduksi', 'Diproduksi'], ['reject', 'Reject'], ['material', 'Material terpakai']].map(([key, label]) => ({ key, label })),
      };
    }

    if (jenis === 'stok-expired') {
      const refDate = f.tanggal_acuan ?? hariIniWib();
      const rows: Report['baris'] = [];
      for (const b of sortBatchesFefo(s.batches as BatchRow[])) {
        if (b.hasil_kemasan.length > 0) {
          for (const h of b.hasil_kemasan) {
            if (f.produk && h.kode_produk !== f.produk) continue;
            const keluar = keluarOfVarian(b.kode_batch, h.id);
            const sisa = Math.max(0, h.jumlah_kemasan - keluar);
            const { status, sisaHari } = calculateBatchStatus(
              sisa,
              b.tanggal_expired,
              10,
              refDate,
            );
            rows.push({
              kode_batch: b.kode_batch,
              produk: h.nama_produk,
              diproduksi: h.jumlah_kemasan,
              keluar,
              sisa,
              expired: day(b.tanggal_expired),
              sisa_hari: sisaHari,
              status,
            });
          }
        } else {
          if (f.produk && b.kode_produk !== f.produk) continue;
          const keluar = keluarOf(b.kode_batch);
          const sisa = b.jumlah_diproduksi - keluar;
          const { status, sisaHari } = calculateBatchStatus(
            sisa,
            b.tanggal_expired,
            10,
            refDate,
          );
          rows.push({
            kode_batch: b.kode_batch,
            produk: b.nama_produk,
            diproduksi: b.jumlah_diproduksi,
            keluar,
            sisa,
            expired: day(b.tanggal_expired),
            sisa_hari: sisaHari,
            status,
          });
        }
      }
      const baris = rows
        .filter((r) => !f.status || r.status === f.status || formatIstilah(String(r.status)) === f.status)
        .map((r) => ({ ...r, status: formatIstilah(String(r.status)) }));
      return {
        jenis, judul: 'Stok dan kedaluwarsa produk', baris,
        kolom: [['kode_batch', 'Batch'], ['produk', 'Produk'], ['diproduksi', 'Diproduksi'], ['keluar', 'Keluar'], ['sisa', 'Sisa'], ['expired', 'Tanggal kedaluwarsa'], ['sisa_hari', 'Sisa hari'], ['status', 'Status']].map(([key, label]) => ({ key, label })),
      };
    }

    if (jenis === 'produk-keluar') {
      const g = new Map<string, { kode_batch: string; varian: string; tujuan: string; transaksi: number; jumlah: number }>();
      for (const k of s.keluar.filter((k) => inRange(k.tanggal) && (!f.tujuan || k.tujuan === f.tujuan))) {
        const varian = k.nama_varian ?? s.batches.find((b) => b.kode_batch === k.kode_batch)?.nama_produk ?? '-';
        const key = `${k.kode_batch}|${varian}|${k.tujuan}`;
        const cur = g.get(key) ?? { kode_batch: k.kode_batch, varian, tujuan: k.tujuan, transaksi: 0, jumlah: 0 };
        cur.transaksi += 1; cur.jumlah += k.jumlah; g.set(key, cur);
      }
      return {
        jenis, judul: 'Rekap produk keluar', baris: [...g.values()],
        kolom: [['kode_batch', 'Batch'], ['varian', 'Varian'], ['tujuan', 'Tujuan'], ['transaksi', 'Transaksi'], ['jumlah', 'Jumlah']].map(([key, label]) => ({ key, label })),
      };
    }

    if (jenis === 'kedaluwarsa-pemusnahan') {
      const refDate = f.tanggal_acuan ?? hariIniWib();
      const round2 = (v: number) => Math.round(v * 100) / 100;
      const rowsWithOrder: Array<{
        row: Report['baris'][number];
        orderId: number;
      }> = [];

      // 1. Bahan baku yang sudah dipisahkan/dimusnahkan lewat penyesuaian stok
      for (const p of s.penyesuaian) {
        if (
          p.jenis_item !== 'bahan' ||
          p.selisih >= 0 ||
          !/kedaluwarsa|expired|musnah|buang|pisah|tarik|rusak|basi/i.test(p.alasan) ||
          !inRange(p.tanggal)
        ) {
          continue;
        }
        const info = s.items.find(
          (i) => i.jenis === 'bahan' && i.kode === p.kode_item,
        );
        rowsWithOrder.push({
          orderId: p.id,
          row: {
            tanggal: p.tanggal,
            kategori: 'Bahan baku',
            kode: p.kode_item,
            nama: info?.nama ?? p.kode_item,
            status: 'Dipisahkan / Dimusnahkan',
            jumlah: round2(Math.abs(p.selisih)),
            satuan: info?.satuan ?? '-',
            keterangan: formatIstilah(p.alasan),
          },
        });
      }

      // 2. Semua produk jadi yang dipisahkan/dimusnahkan (tujuan rusak)
      for (const k of s.keluar) {
        if (k.tujuan !== 'rusak' || !inRange(k.tanggal)) continue;
        const batch = s.batches.find((b) => b.kode_batch === k.kode_batch);
        const batchExpired = batch ? day(batch.tanggal_expired) : '';
        const isPastExpiry = batchExpired !== '' && batchExpired < k.tanggal;
        const defaultKeterangan = isPastExpiry
          ? `Pemusnahan produk kedaluwarsa (tanggal kedaluwarsa ${batchExpired})`
          : 'Pemusnahan produk rusak';
        rowsWithOrder.push({
          orderId: k.id,
          row: {
            tanggal: k.tanggal,
            kategori: 'Produk jadi',
            kode: k.kode_batch,
            nama: k.nama_varian ?? batch?.nama_produk ?? k.kode_batch,
            status: 'Dimusnahkan (Rusak)',
            jumlah: k.jumlah,
            satuan: k.id_hasil_kemasan != null ? 'kemasan' : 'pcs',
            keterangan: formatIstilah(k.keterangan?.trim() || defaultKeterangan),
          },
        });
      }

      // 3. Bahan baku kedaluwarsa yang masih tersisa (alokasi FEFO kronologis)
      const logOrder = extractBahanLogOrder(s.logsBahan);
      for (const item of s.items.filter((i) => i.jenis === 'bahan')) {
        const lotRows = s.lot.filter((l) => l.kode_bahan === item.kode);
        const pemakaianRows = s.pemakaian.filter(
          (p) => p.jenis === 'bahan' && p.kode_material === item.kode,
        );
        const penyesuaianRows = s.penyesuaian.filter(
          (p) => p.jenis_item === 'bahan' && p.kode_item === item.kode,
        );
        const fefoLots = allocateFefoLots({
          masukList: lotRows.map((l) => ({
            id: l.id,
            tanggal: l.tanggal,
            jumlah: l.jumlah,
            no_lot: l.no_lot,
            tgl_sangrai: l.tgl_sangrai,
            tgl_kedaluwarsa: l.tgl_kedaluwarsa,
            orderKey: logOrder.masukOrder.get(l.id),
          })),
          pemakaianList: pemakaianRows.map((p) => ({
            id: p.id,
            tanggal: tglProduksi(p.kode_batch) || refDate,
            id_bahan_masuk: p.id_bahan_masuk ?? null,
            jumlah_terpakai: p.jumlah_terpakai,
            jumlah_rusak: p.jumlah_rusak,
          })),
          penyesuaianList: penyesuaianRows.map((p) => ({
            id: p.id,
            tanggal: p.tanggal,
            selisih: p.selisih,
            alasan: p.alasan,
            orderKey: logOrder.getPenyesuaianOrder({
              id: p.id,
              kode_item: p.kode_item,
              selisih: p.selisih,
              alasan: p.alasan,
            }),
          })),
          referenceDate: refDate,
        });

        for (const l of fefoLots) {
          if (
            !l.tgl_kedaluwarsa ||
            l.perkiraan_sisa <= 0 ||
            l.expiry_status !== 'kedaluwarsa'
          ) {
            continue;
          }
          if (f.to && l.tgl_kedaluwarsa > f.to) continue;
          rowsWithOrder.push({
            orderId: l.id_masuk,
            row: {
              tanggal: l.tgl_kedaluwarsa,
              kategori: 'Bahan baku',
              kode: item.kode,
              nama: item.nama,
              status: 'Belum dipisahkan',
              jumlah: l.perkiraan_sisa,
              satuan: item.satuan,
              keterangan: `Lot ${l.no_lot ?? `#${l.id_masuk}`} melewati kedaluwarsa — jangan dicampur stok bagus`,
            },
          });
        }
      }

      // 4. Produk jadi kedaluwarsa yang masih tersisa
      for (const b of s.batches) {
        const expDate = day(b.tanggal_expired);
        if (f.to && expDate > f.to) continue;
        if (b.hasil_kemasan.length > 0) {
          for (const h of b.hasil_kemasan) {
            const sisaVarian = Math.max(
              0,
              h.jumlah_kemasan - keluarOfVarian(b.kode_batch, h.id),
            );
            if (sisaVarian <= 0) continue;
            const { status } = calculateBatchStatus(sisaVarian, expDate, 10, refDate);
            if (status !== 'Expired') continue;
            rowsWithOrder.push({
              orderId: h.id,
              row: {
                tanggal: expDate,
                kategori: 'Produk jadi',
                kode: b.kode_batch,
                nama: h.nama_produk,
                status: 'Belum dimusnahkan',
                jumlah: sisaVarian,
                satuan: 'kemasan',
                keterangan: 'Batch melewati masa simpan — tarik dan musnahkan (rusak)',
              },
            });
          }
        } else {
          const sisa = b.jumlah_diproduksi - keluarOf(b.kode_batch);
          if (sisa <= 0) continue;
          const { status } = calculateBatchStatus(sisa, expDate, 10, refDate);
          if (status !== 'Expired') continue;
          rowsWithOrder.push({
            orderId: 0,
            row: {
              tanggal: expDate,
              kategori: 'Produk jadi',
              kode: b.kode_batch,
              nama: b.nama_produk,
              status: 'Belum dimusnahkan',
              jumlah: sisa,
              satuan: 'pcs',
              keterangan: 'Batch melewati masa simpan — tarik dan musnahkan (rusak)',
            },
          });
        }
      }

      rowsWithOrder.sort((a, b) => {
        const aPending = String(a.row.status).startsWith('Belum') ? 0 : 1;
        const bPending = String(b.row.status).startsWith('Belum') ? 0 : 1;
        if (aPending !== bPending) return aPending - bPending;
        const dateCmp = String(b.row.tanggal).localeCompare(String(a.row.tanggal));
        if (dateCmp !== 0) return dateCmp;
        return b.orderId - a.orderId;
      });

      return {
        jenis,
        judul: 'Kedaluwarsa & pemusnahan',
        baris: rowsWithOrder.map((entry) => entry.row),
        kolom: [
          ['tanggal', 'Tanggal'],
          ['kategori', 'Kategori'],
          ['kode', 'Kode / Batch'],
          ['nama', 'Nama'],
          ['status', 'Status'],
          ['jumlah', 'Jumlah'],
          ['satuan', 'Satuan'],
          ['keterangan', 'Keterangan'],
        ].map(([key, label]) => ({ key, label })),
      };
    }

    if (jenis === 'ketertelusuran') {
      if (!f.kode_batch) throw new BadRequestException('Kode batch wajib diisi.');
      const j = await this.jejak(f.kode_batch);
      const baris = [
        ...j.hasil_kemasan.map((h) => ({
          bagian: 'Hasil kemasan',
          kode: h.kode_produk,
          tanggal: j.batch.tanggal_produksi,
          jumlah: h.jumlah_kemasan,
          rusak: 0,
          keterangan: `${h.nama_produk} · keluar ${h.jumlah_keluar} · sisa ${h.sisa_kemasan} kemasan`,
        })),
        ...j.material.map((m) => ({ bagian: 'Material', kode: `${m.jenis}: ${m.kode_material}`, tanggal: '', jumlah: m.jumlah_terpakai, rusak: m.jumlah_rusak,
          keterangan: m.lot ? `Lot ${m.lot.no_lot ?? '-'}; sangrai ${m.lot.tgl_sangrai ?? '-'}; kedaluwarsa ${m.lot.tgl_kedaluwarsa ?? '-'}` : '' })),
        ...j.keluar.map((k) => ({ bagian: 'Produk keluar', kode: k.varian ? `${k.tujuan} (${k.varian})` : k.tujuan, tanggal: k.tanggal, jumlah: k.jumlah, rusak: 0, keterangan: formatIstilah(k.keterangan ?? '') })),
      ];
      return {
        jenis, judul: `Ketertelusuran batch ${f.kode_batch}`, baris,
        kolom: [['bagian', 'Bagian'], ['kode', 'Kode / tujuan'], ['tanggal', 'Tanggal'], ['jumlah', 'Jumlah'], ['rusak', 'Rusak'], ['keterangan', 'Keterangan']].map(([key, label]) => ({ key, label })),
      };
    }
    throw new NotFoundException('Jenis laporan tidak dikenal.');
  }

  /** D-09 dan R-E: satu batch beserta material dan produk keluarnya. */
  async jejak(kode: string) {
    const s = await this.snapshot();
    const batch = s.batches.find((b) => b.kode_batch === kode);
    if (!batch) throw new NotFoundException('Batch tidak ditemukan.');
    const keluar = s.keluar.filter((k) => k.kode_batch === kode);
    const jumlahKeluar = keluar.reduce((a, k) => a + k.jumlah, 0);
    const hasilKemasan = batch.hasil_kemasan.map((h) => {
      const jKeluar = keluar
        .filter((k) => k.id_hasil_kemasan === h.id)
        .reduce((a, k) => a + k.jumlah, 0);
      return {
        id: h.id,
        kode_produk: h.kode_produk,
        nama_produk: h.nama_produk,
        kode_kemasan: h.kode_kemasan,
        jumlah_kemasan: h.jumlah_kemasan,
        jumlah_keluar: jKeluar,
        sisa_kemasan: Math.max(0, h.jumlah_kemasan - jKeluar),
      };
    });
    const produkLabel =
      hasilKemasan.length > 1
        ? hasilKemasan
            .map((h) => `${h.nama_produk} (${h.jumlah_kemasan})`)
            .join(', ')
        : batch.nama_produk;
    return {
      batch: {
        kode_batch: batch.kode_batch, produk: produkLabel, tanggal_produksi: batch.tanggal_produksi,
        tanggal_expired: day(batch.tanggal_expired), pelaksana: batch.pelaksana,
        jumlah_diproduksi: batch.jumlah_diproduksi, jumlah_reject: batch.jumlah_reject,
        jumlah_keluar: jumlahKeluar, sisa: batch.jumlah_diproduksi - jumlahKeluar,
      },
      hasil_kemasan: hasilKemasan,
      material: s.pemakaian.filter((p) => p.kode_batch === kode).map((p) => ({
        // D-09: lot hanya ditampilkan bila tercatat di id_bahan_masuk, tidak ditebak.
        lot:
          (p.jenis === 'bahan' &&
            p.id_bahan_masuk != null &&
            s.lot.find(
              (l) => l.id === p.id_bahan_masuk && l.kode_bahan === p.kode_material,
            )) ||
          null,
        jenis: p.jenis, kode_material: p.kode_material, nama: s.items.find((i) => i.jenis === p.jenis && i.kode === p.kode_material)?.nama ?? p.kode_material,
        jumlah_terpakai: p.jumlah_terpakai, jumlah_rusak: p.jumlah_rusak,
      })),
      keluar: keluar.map((k) => ({
        tanggal: k.tanggal,
        tujuan: k.tujuan,
        jumlah: k.jumlah,
        keterangan: k.keterangan ?? null,
        varian: k.nama_varian ?? null,
      })),
    };
  }
}
