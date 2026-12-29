import { BadRequestException, ConflictException } from '@nestjs/common';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { DemoStore } from '../common/demo-store';
import { PrismaService } from '../prisma/prisma.service';
import { BahanBakuController } from './bahan-baku.controller';
import { BahanBakuService } from './bahan-baku.service';

describe('BahanBakuService & BahanBakuController (A-01 s.d. A-12)', () => {
  let service: BahanBakuService;

  beforeEach(() => {
    const prismaMock = { useDemoMode: true } as unknown as PrismaService;
    const demoStore = new DemoStore();
    service = new BahanBakuService(prismaMock, demoStore);
  });

  it('A-10: returns monitoring balances matching Contoh Data', async () => {
    const res = await service.getMonitoring({ referenceDate: '2026-11-23' });
    expect(res.summary.totalJenis).toBe(5);

    const byKode = new Map(res.items.map((i) => [i.kode_bahan, i]));
    expect(byKode.get('BHN-01')?.sisa).toBe(17.5);
    expect(byKode.get('BHN-02')?.sisa).toBe(11);
    expect(byKode.get('BHN-03')?.sisa).toBe(7.5);
    expect(byKode.get('BHN-04')?.sisa).toBe(10);
    expect(byKode.get('BHN-05')?.sisa).toBe(3.5);

    expect(byKode.get('BHN-04')?.expiry_status).toBe('mendekati');
  });

  it('A-01, A-06, A-08: createMasuk adds stock with lot, sangrai, and expiry', async () => {
    const created = await service.createMasuk({
      kode_bahan: 'BHN-01',
      jumlah: 5.5,
      tanggal: '2026-11-24',
      sumber: 'Hasil penepungan KWT',
      no_lot: 'LOT-24B',
      tgl_sangrai: '2026-11-23',
      catatan: 'Kering optimal',
      tgl_kedaluwarsa: '2027-06-30',
    });

    expect(created.jumlah).toBe(5.5);
    expect(created.no_lot).toBe('LOT-24B');
    expect(created.tgl_sangrai).toBe('2026-11-23');

    const res = await service.getMonitoring();
    const tepung = res.items.find((i) => i.kode_bahan === 'BHN-01');
    expect(tepung?.total_masuk).toBe(55.5);
    expect(tepung?.sisa).toBe(23);
  });

  it('A-05, R-02, R-10: createPenyesuaian enforces non-negative stock and required alasan', async () => {
    await expect(
      service.createPenyesuaian({
        kode_bahan: 'BHN-05',
        selisih: -10,
        alasan: 'Tes negatif',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createPenyesuaian({
        kode_bahan: 'BHN-02',
        selisih: -2,
        alasan: ' ',
      }),
    ).rejects.toThrow(BadRequestException);

    const adj = await service.createPenyesuaian({
      kode_bahan: 'BHN-02',
      selisih: -7,
      alasan: 'Susut timbangan gudang',
    });
    expect(adj.sisa_baru).toBe(4);

    const res = await service.getMonitoring();
    const gula = res.items.find((i) => i.kode_bahan === 'BHN-02');
    expect(gula?.status).toBe('Stok menipis');
  });

  it('A-07: createMaster creates new item and rejects duplicates', async () => {
    await expect(
      service.createMaster({
        kode_bahan: 'BHN-01',
        nama_bahan: 'Duplikat',
        satuan: 'kg',
        stok_minimum: 5,
      }),
    ).rejects.toThrow(ConflictException);

    const created = await service.createMaster({
      kode_bahan: 'SSB-01',
      nama_bahan: 'Susu bubuk',
      satuan: 'kg',
      stok_minimum: 2,
    });
    expect(created.kode_bahan).toBe('SSB-01');

    const detail = await service.getDetail('SSB-01');
    expect(detail.summary.sisa).toBe(0);
    expect(detail.summary.status).toBe('Habis');
  });

  it('blocks deleting an inbound lot referenced by production and deletes an unused lot', async () => {
    await expect(service.deleteMasuk(1)).rejects.toThrow(ConflictException);

    const created = await service.createMasuk({
      kode_bahan: 'BHN-04',
      jumlah: 2,
      sumber: 'Pembelian',
      tgl_kedaluwarsa: '2027-06-30',
    });
    await expect(service.deleteMasuk(created.id)).resolves.toEqual({
      id: created.id,
      deleted: true,
    });
  });

  it('rejects deleting receipts or adjustments that would leave a negative balance', async () => {
    await service.createMaster({
      kode_bahan: 'UJI-01',
      nama_bahan: 'Bahan uji',
      satuan: 'kg',
      stok_minimum: 1,
    });
    const receipt = await service.createMasuk({
      kode_bahan: 'UJI-01',
      jumlah: 5,
      sumber: 'Pembelian',
      tgl_kedaluwarsa: '2027-06-30',
    });
    await service.createPenyesuaian({
      kode_bahan: 'UJI-01',
      selisih: -4,
      alasan: 'Koreksi stok',
    });
    await expect(service.deleteMasuk(receipt.id)).rejects.toThrow(
      ConflictException,
    );

    await service.createMaster({
      kode_bahan: 'UJI-02',
      nama_bahan: 'Bahan uji 2',
      satuan: 'kg',
      stok_minimum: 1,
    });
    const positiveAdjustment = await service.createPenyesuaian({
      kode_bahan: 'UJI-02',
      selisih: 5,
      alasan: 'Koreksi awal',
    });
    await service.createPenyesuaian({
      kode_bahan: 'UJI-02',
      selisih: -3,
      alasan: 'Koreksi lanjutan',
    });
    await expect(
      service.deletePenyesuaian(positiveAdjustment.id),
    ).rejects.toThrow(ConflictException);
  });

  it('blocks deleting a master with history and allows deleting an unused master', async () => {
    await expect(service.deleteMaster('BHN-01')).rejects.toThrow(
      ConflictException,
    );

    await service.createMaster({
      kode_bahan: 'SSB-02',
      nama_bahan: 'Susu bubuk',
      satuan: 'kg',
      stok_minimum: 1,
    });
    await expect(service.deleteMaster('SSB-02')).resolves.toEqual({
      kode_bahan: 'SSB-02',
      deleted: true,
    });
  });

  it('R-11: getDetail orders FEFO lots by earliest expiry', async () => {
    await service.createMasuk({
      kode_bahan: 'BHN-04',
      jumlah: 10,
      tanggal: '2026-11-24',
      sumber: 'Pembelian baru',
      tgl_kedaluwarsa: '2027-01-15',
    });

    const detail = await service.getDetail('BHN-04');
    expect(detail.fefo_lots).toHaveLength(2);
    expect(detail.fefo_lots[0].tgl_kedaluwarsa).toBe('2026-11-30');
    expect(detail.fefo_lots[1].tgl_kedaluwarsa).toBe('2027-01-15');
  });

  it('E-01: controller defines RBAC role metadata for write endpoints', () => {
    expect(
      Reflect.getMetadata(ROLES_KEY, BahanBakuController.prototype.createMaster),
    ).toEqual(['ADMIN']);
    expect(
      Reflect.getMetadata(
        ROLES_KEY,
        BahanBakuController.prototype.createPenyesuaian,
      ),
    ).toEqual(['ADMIN', 'PENGURUS']);
    expect(
      Reflect.getMetadata(ROLES_KEY, BahanBakuController.prototype.createMasuk),
    ).toEqual(['ADMIN', 'OPERATOR', 'PENGURUS']);
  });

  it('computes stok_kedaluwarsa and stok_layak_pakai, bases status on usable stock, and clears expiry after disposal', async () => {
    const before = await service.getMonitoring({ referenceDate: '2026-12-05' });
    const telurBefore = before.items.find((i) => i.kode_bahan === 'BHN-04');
    expect(telurBefore?.expiry_status).toBe('kedaluwarsa');
    expect(telurBefore?.stok_kedaluwarsa).toBe(10);
    expect(telurBefore?.stok_layak_pakai).toBe(0);
    expect(telurBefore?.jumlah_lot_kedaluwarsa).toBe(1);
    expect(telurBefore?.status).toBe('Habis');

    // Tambah stok baru tanpa tanggal kedaluwarsa (min 5 -> layak pakai 10 = Stok menipis)
    await service.createMasuk({
      kode_bahan: 'BHN-04',
      jumlah: 10,
      tanggal: '2026-12-05',
      sumber: 'Pembelian segar',
      tgl_kedaluwarsa: '2027-06-30',
    });
    const mixed = await service.getMonitoring({ referenceDate: '2026-12-05' });
    const telurMixed = mixed.items.find((i) => i.kode_bahan === 'BHN-04');
    expect(telurMixed?.sisa).toBe(20);
    expect(telurMixed?.stok_kedaluwarsa).toBe(10);
    expect(telurMixed?.stok_layak_pakai).toBe(10);
    expect(telurMixed?.status).toBe('Aman');

    const onlyExpired = await service.getMonitoring({
      referenceDate: '2026-12-05',
      status: 'kedaluwarsa',
    });
    expect(onlyExpired.items.some((i) => i.kode_bahan === 'BHN-04')).toBe(true);

    await service.createPenyesuaian({
      kode_bahan: 'BHN-04',
      tanggal: '2026-12-05',
      selisih: -10,
      alasan: 'Pemusnahan bahan kedaluwarsa (expired 30 Nov 2026)',
    });

    const after = await service.getMonitoring({ referenceDate: '2026-12-05' });
    const telurAfter = after.items.find((i) => i.kode_bahan === 'BHN-04');
    expect(telurAfter?.sisa).toBe(10);
    expect(telurAfter?.stok_kedaluwarsa).toBe(0);
    expect(telurAfter?.stok_layak_pakai).toBe(10);
    expect(telurAfter?.status).toBe('Aman');
    expect(telurAfter?.expiry_status).toBe('aman');
  });

  it('chronological FEFO preserves new lot expiry (10 Nov) after old lot (30 Nov) is disposed on the same day', async () => {
    // 1. Buang lot lama BHN-04 (sisa 10 kg, exp 2026-11-30) pada 2026-12-29
    await service.createPenyesuaian({
      kode_bahan: 'BHN-04',
      tanggal: '2026-12-29',
      selisih: -10,
      alasan: 'Pemusnahan bahan kedaluwarsa (expired 30 Nov 2026)',
    });

    // 2. Catat lot baru pada hari yang sama dengan tgl_kedaluwarsa 2026-11-10
    await service.createMasuk({
      kode_bahan: 'BHN-04',
      tanggal: '2026-12-29',
      jumlah: 10,
      sumber: 'Pembelian',
      tgl_kedaluwarsa: '2026-11-10',
    });

    const mon = await service.getMonitoring({ referenceDate: '2026-12-29' });
    const telur = mon.items.find((i) => i.kode_bahan === 'BHN-04');
    expect(telur?.sisa).toBe(10);
    expect(telur?.stok_kedaluwarsa).toBe(10);
    expect(telur?.nearest_expiry).toBe('2026-11-10');
    expect(telur?.expired_expiries).toEqual(['2026-11-10']);

    const detail = await service.getDetail('BHN-04', {
      referenceDate: '2026-12-29',
    });
    const oldLot = detail.fefo_lots.find(
      (l) => l.tgl_kedaluwarsa === '2026-11-30',
    );
    const newLot = detail.fefo_lots.find(
      (l) => l.tgl_kedaluwarsa === '2026-11-10',
    );
    expect(oldLot?.perkiraan_sisa).toBe(0);
    expect(newLot?.perkiraan_sisa).toBe(10);
  });

  it('chronological FEFO keeps disposed old lot (30 Nov) at 0 even when new entry has backdated tanggal', async () => {
    // 1. Buang lot lama BHN-04 (sisa 10 kg, exp 2026-11-30) pada 2026-12-29
    await service.createPenyesuaian({
      kode_bahan: 'BHN-04',
      tanggal: '2026-12-29',
      selisih: -10,
      alasan: 'Pemusnahan bahan kedaluwarsa (tanggal kedaluwarsa 30 Nov 2026)',
    });

    // 2. Tambah lot baru dengan tanggal mundur (2026-11-01) dan tgl_kedaluwarsa 2026-10-10
    await service.createMasuk({
      kode_bahan: 'BHN-04',
      tanggal: '2026-11-01',
      jumlah: 10,
      sumber: 'Pembelian',
      tgl_kedaluwarsa: '2026-10-10',
    });

    const mon = await service.getMonitoring({ referenceDate: '2026-12-29' });
    const telur = mon.items.find((i) => i.kode_bahan === 'BHN-04');
    expect(telur?.sisa).toBe(10);
    expect(telur?.stok_kedaluwarsa).toBe(10);
    expect(telur?.nearest_expiry).toBe('2026-10-10');
    expect(telur?.expired_expiries).toEqual(['2026-10-10']);

    const detail = await service.getDetail('BHN-04', {
      referenceDate: '2026-12-29',
    });
    const oldLot = detail.fefo_lots.find(
      (l) => l.tgl_kedaluwarsa === '2026-11-30',
    );
    const newLot = detail.fefo_lots.find(
      (l) => l.tgl_kedaluwarsa === '2026-10-10',
    );
    expect(oldLot?.perkiraan_sisa).toBe(0);
    expect(newLot?.perkiraan_sisa).toBe(10);
  });

  it('positive recount after disposing all expired stock stays usable and never revives expired lot', async () => {
    // 1. Buang seluruh lot kedaluwarsa BHN-04 (sisa 10 kg, exp 2026-11-30) pada 2026-12-29
    await service.createPenyesuaian({
      kode_bahan: 'BHN-04',
      tanggal: '2026-12-29',
      selisih: -10,
      alasan: 'Pemusnahan bahan kedaluwarsa (tanggal kedaluwarsa 30 Nov 2026)',
    });

    // 2. Hitung ulang stok dari 0 menjadi 2 kg
    await service.createPenyesuaian({
      kode_bahan: 'BHN-04',
      tanggal: '2026-12-29',
      selisih: 2,
      alasan: 'Hitung ulang fisik',
    });

    const mon = await service.getMonitoring({ referenceDate: '2026-12-29' });
    const telur = mon.items.find((i) => i.kode_bahan === 'BHN-04');
    expect(telur?.sisa).toBe(2);
    expect(telur?.stok_kedaluwarsa).toBe(0);
    expect(telur?.stok_layak_pakai).toBe(2);
    expect(telur?.jumlah_lot_kedaluwarsa).toBe(0);
    expect(telur?.expired_expiries).toEqual([]);
    expect(telur?.expiry_status).toBe('tidak_ada');
    expect(telur?.status).toBe('Stok menipis');

    const detail = await service.getDetail('BHN-04', {
      referenceDate: '2026-12-29',
    });
    const oldLot = detail.fefo_lots.find(
      (l) => l.tgl_kedaluwarsa === '2026-11-30',
    );
    expect(oldLot?.perkiraan_sisa).toBe(0);

    // 3. Hitung ulang turun 1 kg (koreksi susut) -> menyerap dari unallocatedUsable
    await service.createPenyesuaian({
      kode_bahan: 'BHN-04',
      tanggal: '2026-12-29',
      selisih: -1,
      alasan: 'Koreksi susut',
    });

    // 4. Tambah lot baru 10 kg layak pakai -> tetap utuh 10 kg
    await service.createMasuk({
      kode_bahan: 'BHN-04',
      tanggal: '2026-12-29',
      jumlah: 10,
      sumber: 'Pembelian segar',
      tgl_kedaluwarsa: '2027-06-30',
    });

    const after = await service.getMonitoring({ referenceDate: '2026-12-29' });
    const telurAfter = after.items.find((i) => i.kode_bahan === 'BHN-04');
    expect(telurAfter?.sisa).toBe(11);
    expect(telurAfter?.stok_layak_pakai).toBe(11);
    expect(telurAfter?.stok_kedaluwarsa).toBe(0);

    const detailAfter = await service.getDetail('BHN-04', {
      referenceDate: '2026-12-29',
    });
    const newLot = detailAfter.fefo_lots.find(
      (l) => l.tgl_kedaluwarsa === '2027-06-30',
    );
    expect(newLot?.perkiraan_sisa).toBe(10);
  });

  it('positive recount while expired lot is still present does not inflate expired stock', async () => {
    // Lot lama BHN-04 (10 kg, exp 2026-11-30) belum dibuang, lalu hitung ulang +2
    await service.createPenyesuaian({
      kode_bahan: 'BHN-04',
      tanggal: '2026-12-29',
      selisih: 2,
      alasan: 'Hitung ulang fisik',
    });

    const mon = await service.getMonitoring({ referenceDate: '2026-12-29' });
    const telur = mon.items.find((i) => i.kode_bahan === 'BHN-04');
    expect(telur?.sisa).toBe(12);
    expect(telur?.stok_kedaluwarsa).toBe(10);
    expect(telur?.stok_layak_pakai).toBe(2);
  });
});
