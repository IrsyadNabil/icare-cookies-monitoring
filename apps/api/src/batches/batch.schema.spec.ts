import { createBatchSchema } from '@cookies/shared';

describe('createBatchSchema: pemakaian material', () => {
  const bahan = {
    jenis: 'bahan',
    kode_material: 'BHN-01',
    jumlah_terpakai: 2.5,
  };
  const valid = (material: unknown) =>
    createBatchSchema.safeParse({
      tanggal_produksi: '2026-12-29',
      kode_produk: 'CKJ-250',
      jumlah_diproduksi: 10,
      pelaksana: 'Operator',
      material,
    }).success;

  it.each([
    ['tidak dikirim', undefined],
    ['array kosong', []],
    ['null', null],
    ['bukan array', 'BHN-01'],
    ['tanpa bahan baku', [{ ...bahan, jenis: 'label' }]],
    ['jumlah 0', [{ ...bahan, jumlah_terpakai: 0 }]],
    ['jumlah negatif', [{ ...bahan, jumlah_terpakai: -1 }]],
    ['jumlah bukan angka', [{ ...bahan, jumlah_terpakai: 'abc' }]],
    ['kode kosong', [{ ...bahan, kode_material: ' ' }]],
  ])('menolak material %s', (_, material) => {
    expect(valid(material)).toBe(false);
  });

  it('menerima satu bahan baku dengan jumlah valid', () => {
    expect(valid([bahan])).toBe(true);
  });

  it('menerima kode_batch dengan akhiran ukuran, satuan_hasil kemasan, dan suffix_kemasan', () => {
    const res = createBatchSchema.safeParse({
      kode_batch: 'CKJ-261231-01-250G',
      tanggal_produksi: '2026-12-31',
      kode_produk: 'CKJ-250',
      jumlah_diproduksi: 3,
      jumlah_reject: 0,
      pelaksana: 'Operator',
      satuan_hasil: 'kemasan',
      suffix_kemasan: '250G',
      material: [bahan],
    });
    expect(res.success).toBe(true);
  });

  it('menerima hasil_kemasan multi-varian dalam satu batch', () => {
    const res = createBatchSchema.safeParse({
      tanggal_produksi: '2026-12-31',
      kode_produk: 'CKJ-250',
      jumlah_diproduksi: 5,
      jumlah_reject: 0,
      pelaksana: 'Operator',
      satuan_hasil: 'kemasan',
      hasil_kemasan: [
        { kode_produk: 'CKJ-250', kode_kemasan: 'KMS-01', jumlah_kemasan: 3 },
        { kode_produk: 'CKJ-500', kode_kemasan: 'KMS-02', jumlah_kemasan: 2 },
      ],
      material: [bahan],
    });
    expect(res.success).toBe(true);
  });
});
