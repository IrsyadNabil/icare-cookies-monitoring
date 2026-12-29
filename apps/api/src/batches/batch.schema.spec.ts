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
});
