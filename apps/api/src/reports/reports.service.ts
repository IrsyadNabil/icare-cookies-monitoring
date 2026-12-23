import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DemoStore } from '../common/demo-store';
import {
  calculateBatchStatus,
  calculateStockBalance,
  sortBatchesFefo,
} from '../common/stock-rules';
import { PrismaService } from '../prisma/prisma.service';

type Jenis = 'bahan' | 'kemasan' | 'label' | 'perlengkapan';
const day = (d: Date | string) =>
  (typeof d === 'string' ? d : d.toISOString()).slice(0, 10);
const n = (v: unknown) => Number(v);

interface BatchRow {
  kode_batch: string;
  nama_produk: string;
  kode_produk: string;
  jumlah_diproduksi: number;
  jumlah_reject: number;
  tanggal_produksi: string;
  tanggal_expired: string;
  pelaksana: string;
}

export interface Report {
  jenis: string;
  judul: string;
  kolom: { key: string; label: string }[];
  baris: Record<string, string | number>[];
}
export interface Filter {
  from?: string;
  to?: string;
  item?: string;
  kategori?: string;
  produk?: string;
  status?: string;
  tujuan?: string;
  kode_batch?: string;
  tanggal_acuan?: string;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly demo: DemoStore,
  ) {}

  /** Satu potret data dalam bentuk seragam, dari mode demo maupun database. */
  private async snapshot() {
    if (this.prisma.useDemoMode) {
      const d = this.demo;
      const item = (
        jenis: Jenis,
        kode: string,
        nama: string,
        satuan: string,
        min: number,
      ) => ({ jenis, kode, nama, satuan, stok_minimum: min });
      return {
        items: [
          ...d.masterBahan.map((m) =>
            item('bahan', m.kode_bahan, m.nama_bahan, m.satuan, m.stok_minimum),
          ),
          ...d.masterKemasan.map((m) =>
            item(
              'kemasan',
              m.kode_kemasan,
              m.nama_ukuran,
              m.satuan,
              m.stok_minimum,
            ),
          ),
          ...d.masterLabel.map((m) =>
            item('label', m.kode_label, m.nama_varian, 'pcs', m.stok_minimum),
          ),
          ...d.masterPerlengkapan.map((m) =>
            item(
              'perlengkapan',
              m.kode_perlengkapan,
              m.nama_perlengkapan,
              m.satuan,
              m.stok_minimum,
            ),
          ),
        ],
        masuk: [
          ...d.bahanMasuk.map((r) => ({
            jenis: 'bahan',
            kode: r.kode_bahan,
            tanggal: r.tanggal,
            jumlah: r.jumlah,
          })),
          ...d.kemasanMasuk.map((r) => ({
            jenis: 'kemasan',
            kode: r.kode_kemasan,
            tanggal: r.tanggal,
            jumlah: r.jumlah,
          })),
          ...d.labelMasuk.map((r) => ({
            jenis: 'label',
            kode: r.kode_label,
            tanggal: r.tanggal,
            jumlah: r.jumlah,
          })),
          ...d.perlengkapanMasuk.map((r) => ({
            jenis: 'perlengkapan',
            kode: r.kode_perlengkapan,
            tanggal: r.tanggal,
            jumlah: r.jumlah,
          })),
        ],
        lot: d.bahanMasuk.map((l) => ({
          id: l.id,
          kode_bahan: l.kode_bahan,
          no_lot: l.no_lot ?? null,
          tgl_sangrai: l.tgl_sangrai ?? null,
          tgl_kedaluwarsa: l.tgl_kedaluwarsa ?? null,
        })),
        pemakaian: d.pemakaianMaterial,
        penyesuaian: d.penyesuaianStok,
        batches: d.batches,
        keluar: d.produkKeluar,
      };
    }
    const p = this.prisma;
    const [mb, mk, ml, mp, ib, ik, il, ip, pem, pen, bat, kel] =
      await Promise.all([
        p.masterBahan.findMany(),
        p.masterKemasan.findMany(),
        p.masterLabel.findMany(),
        p.masterPerlengkapan.findMany(),
        p.bahanMasuk.findMany(),
        p.kemasanMasuk.findMany(),
        p.labelMasuk.findMany(),
        p.perlengkapanMasuk.findMany(),
        p.pemakaianMaterialBatch.findMany(),
        p.penyesuaianStok.findMany(),
        p.batchProduksi.findMany({ include: { produk: true } }),
        p.produkKeluar.findMany(),
      ]);
    const item = (
      jenis: Jenis,
      kode: string,
      nama: string,
      satuan: string,
      min: unknown,
    ) => ({ jenis, kode, nama, satuan, stok_minimum: n(min) });
    const masuk = (
      jenis: Jenis,
      rows: { tanggal: Date; jumlah: unknown }[],
      key: (r: never) => string,
    ) =>
      rows.map((r) => ({
        jenis,
        kode: key(r as never),
        tanggal: day(r.tanggal),
        jumlah: n(r.jumlah),
      }));
    return {
      items: [
        ...mb.map((m) =>
          item('bahan', m.kode_bahan, m.nama_bahan, m.satuan, m.stok_minimum),
        ),
        ...mk.map((m) =>
          item(
            'kemasan',
            m.kode_kemasan,
            m.nama_ukuran,
            m.satuan,
            m.stok_minimum,
          ),
        ),
        ...ml.map((m) =>
          item('label', m.kode_label, m.nama_varian, 'pcs', m.stok_minimum),
        ),
        ...mp.map((m) =>
          item(
            'perlengkapan',
            m.kode_perlengkapan,
            m.nama_perlengkapan,
            m.satuan,
            m.stok_minimum,
          ),
        ),
      ],
      masuk: [
        ...masuk('bahan', ib, (r: { kode_bahan: string }) => r.kode_bahan),
        ...masuk(
          'kemasan',
          ik,
          (r: { kode_kemasan: string }) => r.kode_kemasan,
        ),
        ...masuk('label', il, (r: { kode_label: string }) => r.kode_label),
        ...masuk(
          'perlengkapan',
          ip,
          (r: { kode_perlengkapan: string }) => r.kode_perlengkapan,
        ),
      ],
      lot: ib.map((l) => ({
        id: l.id,
        kode_bahan: l.kode_bahan,
        no_lot: l.no_lot,
        tgl_sangrai: l.tgl_sangrai && day(l.tgl_sangrai),
        tgl_kedaluwarsa: l.tgl_kedaluwarsa && day(l.tgl_kedaluwarsa),
      })),
      pemakaian: pem.map((r) => ({
        ...r,
        jumlah_terpakai: n(r.jumlah_terpakai),
        jumlah_rusak: n(r.jumlah_rusak),
      })),
      penyesuaian: pen.map((r) => ({
        ...r,
        tanggal: day(r.tanggal),
        selisih: n(r.selisih),
      })),
      batches: bat.map((b) => ({
        ...b,
        nama_produk: b.produk.nama_produk,
        tanggal_produksi: day(b.tanggal_produksi),
        tanggal_expired: day(b.tanggal_expired),
      })),
      keluar: kel.map((k) => ({ ...k, tanggal: day(k.tanggal) })),
    };
  }

  async build(jenis: string, f: Filter): Promise<Report> {
    const s = await this.snapshot();
    const inRange = (t: string) =>
      (!f.from || t >= f.from) && (!f.to || t <= f.to);
    const keluarOf = (kode: string) =>
      s.keluar
        .filter((k) => k.kode_batch === kode)
        .reduce((a, k) => a + k.jumlah, 0);
    const tglProduksi = (kode: string) =>
      s.batches.find((b) => b.kode_batch === kode)?.tanggal_produksi ?? '';

    if (jenis === 'kartu-stok') {
      // R-A: riwayat per item. Sisa berjalan dihitung dari seluruh transaksi, lalu dipotong per periode.
      const baris: Report['baris'] = [];
      for (const i of s.items.filter((i) => (!f.kategori || i.jenis === f.kategori) && (!f.item || i.kode === f.item))) {
        const gerak = [
          ...s.masuk
            .filter((m) => m.jenis === i.jenis && m.kode === i.kode)
            .map((m) => ({
              tanggal: m.tanggal,
              keterangan: 'Masuk',
              masuk: m.jumlah,
              terpakai: 0,
              rusak: 0,
              penyesuaian: 0,
            })),
          ...s.pemakaian
            .filter((p) => p.jenis === i.jenis && p.kode_material === i.kode)
            .map((p) => ({
              tanggal: tglProduksi(p.kode_batch),
              keterangan: `Batch ${p.kode_batch}`,
              masuk: 0,
              terpakai: p.jumlah_terpakai,
              rusak: p.jumlah_rusak,
              penyesuaian: 0,
            })),
          ...s.penyesuaian
            .filter((p) => p.jenis_item === i.jenis && p.kode_item === i.kode)
            .map((p) => ({
              tanggal: p.tanggal,
              keterangan: `Penyesuaian: ${p.alasan}`,
              masuk: 0,
              terpakai: 0,
              rusak: 0,
              penyesuaian: p.selisih,
            })),
        ].sort((a, b) => a.tanggal.localeCompare(b.tanggal)); // stabil: pada tanggal sama, masuk lebih dulu

        const info = {
          jenis: i.jenis,
          kode: i.kode,
          nama: i.nama,
          satuan: i.satuan,
        };
        let sisa = 0;
        let saldoAwalDitulis = !f.from;
        const tulisSaldoAwal = () => {
          if (saldoAwalDitulis) return;
          baris.push({
            ...info,
            tanggal: f.from!,
            keterangan: 'Saldo awal',
            masuk: 0,
            terpakai: 0,
            rusak: 0,
            penyesuaian: 0,
            sisa,
          });
          saldoAwalDitulis = true;
        };
        for (const g of gerak) {
          if (f.to && g.tanggal > f.to) break;
          if (inRange(g.tanggal)) tulisSaldoAwal();
          sisa = calculateStockBalance({
            totalMasuk: sisa + g.masuk,
            totalTerpakai: g.terpakai,
            totalRusak: g.rusak,
            totalPenyesuaian: g.penyesuaian,
          });
          if (inRange(g.tanggal)) baris.push({ ...info, ...g, sisa });
        }
        tulisSaldoAwal();
      }
      return {
        jenis,
        judul: 'Kartu stok',
        baris,
        kolom: [
          ['tanggal', 'Tanggal'],
          ['jenis', 'Jenis'],
          ['kode', 'Kode'],
          ['nama', 'Nama'],
          ['satuan', 'Satuan'],
          ['keterangan', 'Keterangan'],
          ['masuk', 'Masuk'],
          ['terpakai', 'Terpakai'],
          ['rusak', 'Rusak'],
          ['penyesuaian', 'Penyesuaian'],
          ['sisa', 'Sisa'],
        ].map(([key, label]) => ({ key, label })),
      };
    }

    if (jenis === 'rekap-produksi') {
      const baris = s.batches
        .filter(
          (b) =>
            inRange(b.tanggal_produksi) &&
            (!f.produk || b.kode_produk === f.produk),
        )
        .map((b) => ({
          kode_batch: b.kode_batch,
          tanggal: b.tanggal_produksi,
          produk: b.nama_produk,
          diproduksi: b.jumlah_diproduksi,
          reject: b.jumlah_reject,
          material: s.pemakaian
            .filter((p) => p.kode_batch === b.kode_batch)
            .map((p) => `${p.kode_material} ${p.jumlah_terpakai}`)
            .join('; '),
        }));
      return {
        jenis,
        judul: 'Rekap produksi per batch',
        baris,
        kolom: [
          ['kode_batch', 'Batch'],
          ['tanggal', 'Tanggal produksi'],
          ['produk', 'Produk'],
          ['diproduksi', 'Diproduksi'],
          ['reject', 'Reject'],
          ['material', 'Material terpakai'],
        ].map(([key, label]) => ({ key, label })),
      };
    }

    if (jenis === 'stok-expired') {
      const baris = sortBatchesFefo(s.batches as BatchRow[])
        .map((b) => {
          const keluar = keluarOf(b.kode_batch);
          const sisa = b.jumlah_diproduksi - keluar;
          const { status, sisaHari } = calculateBatchStatus(
            sisa,
            b.tanggal_expired,
            10,
            f.tanggal_acuan ?? day(new Date()),
          );
          return {
            kode_batch: b.kode_batch,
            produk: b.nama_produk,
            diproduksi: b.jumlah_diproduksi,
            keluar,
            sisa,
            expired: day(b.tanggal_expired),
            sisa_hari: sisaHari,
            status,
          };
        })
        .filter((r) => !f.status || r.status === f.status);
      return {
        jenis,
        judul: 'Stok dan expired produk',
        baris,
        kolom: [
          ['kode_batch', 'Batch'],
          ['produk', 'Produk'],
          ['diproduksi', 'Diproduksi'],
          ['keluar', 'Keluar'],
          ['sisa', 'Sisa'],
          ['expired', 'Expired'],
          ['sisa_hari', 'Sisa hari'],
          ['status', 'Status'],
        ].map(([key, label]) => ({ key, label })),
      };
    }

    if (jenis === 'produk-keluar') {
      const g = new Map<
        string,
        {
          kode_batch: string;
          tujuan: string;
          transaksi: number;
          jumlah: number;
        }
      >();
      for (const k of s.keluar.filter(
        (k) => inRange(k.tanggal) && (!f.tujuan || k.tujuan === f.tujuan),
      )) {
        const key = `${k.kode_batch}|${k.tujuan}`;
        const cur = g.get(key) ?? {
          kode_batch: k.kode_batch,
          tujuan: k.tujuan,
          transaksi: 0,
          jumlah: 0,
        };
        cur.transaksi += 1;
        cur.jumlah += k.jumlah;
        g.set(key, cur);
      }
      return {
        jenis,
        judul: 'Rekap produk keluar',
        baris: [...g.values()],
        kolom: [
          ['kode_batch', 'Batch'],
          ['tujuan', 'Tujuan'],
          ['transaksi', 'Transaksi'],
          ['jumlah', 'Jumlah'],
        ].map(([key, label]) => ({ key, label })),
      };
    }

    if (jenis === 'ketertelusuran') {
      if (!f.kode_batch)
        throw new BadRequestException('Kode batch wajib diisi.');
      const j = await this.jejak(f.kode_batch);
      const baris = [
        ...j.material.map((m) => ({
          bagian: 'Material',
          kode: `${m.jenis}: ${m.kode_material}`,
          tanggal: '',
          jumlah: m.jumlah_terpakai,
          rusak: m.jumlah_rusak,
          keterangan: m.lot
            ? `Lot ${m.lot.no_lot ?? '-'}; sangrai ${m.lot.tgl_sangrai ?? '-'}; kedaluwarsa ${m.lot.tgl_kedaluwarsa ?? '-'}`
            : '',
        })),
        ...j.keluar.map((k) => ({
          bagian: 'Produk keluar',
          kode: k.tujuan,
          tanggal: k.tanggal,
          jumlah: k.jumlah,
          rusak: 0,
          keterangan: k.keterangan ?? '',
        })),
      ];
      return {
        jenis,
        judul: `Ketertelusuran batch ${f.kode_batch}`,
        baris,
        kolom: [
          ['bagian', 'Bagian'],
          ['kode', 'Kode / tujuan'],
          ['tanggal', 'Tanggal'],
          ['jumlah', 'Jumlah'],
          ['rusak', 'Rusak'],
          ['keterangan', 'Keterangan'],
        ].map(([key, label]) => ({ key, label })),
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
    return {
      batch: {
        kode_batch: batch.kode_batch,
        produk: batch.nama_produk,
        tanggal_produksi: batch.tanggal_produksi,
        tanggal_expired: day(batch.tanggal_expired),
        pelaksana: batch.pelaksana,
        jumlah_diproduksi: batch.jumlah_diproduksi,
        jumlah_reject: batch.jumlah_reject,
        jumlah_keluar: jumlahKeluar,
        sisa: batch.jumlah_diproduksi - jumlahKeluar,
      },
      material: s.pemakaian
        .filter((p) => p.kode_batch === kode)
        .map((p) => ({
          // D-09: lot hanya ditampilkan bila tercatat di id_bahan_masuk, tidak ditebak.
          lot:
            (p.jenis === 'bahan' &&
              s.lot.find(
                (l) =>
                  l.id === p.id_bahan_masuk && l.kode_bahan === p.kode_material,
              )) ||
            null,
          jenis: p.jenis,
          kode_material: p.kode_material,
          nama:
            s.items.find(
              (i) => i.jenis === p.jenis && i.kode === p.kode_material,
            )?.nama ?? p.kode_material,
          jumlah_terpakai: p.jumlah_terpakai,
          jumlah_rusak: p.jumlah_rusak,
        })),
      keluar: keluar.map((k) => ({
        tanggal: k.tanggal,
        tujuan: k.tujuan,
        jumlah: k.jumlah,
        keterangan: k.keterangan ?? null,
      })),
    };
  }
}
