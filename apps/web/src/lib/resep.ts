// Takaran untuk 1 kemasan. Ubah di sini kalau resep KWT berubah.
// `satuan` = pengali per satuan stok yang dikenali; `nama` dicocokkan dengan nama barang di stok.
const RESEP: Record<string, { ukuran: RegExp; bahan: { label: string; nama: RegExp; satuan: Record<string, number>; opsional?: boolean }[] }> = {
  'CKJ-250': {
    ukuran: /250\s*g/i,
    bahan: [
      { label: 'Maizena / tepung jagung', nama: /maizena|tepung jagung/i, satuan: { kg: 0.125, g: 125, gram: 125 } },
      { label: 'Margarin / butter', nama: /margarin|butter/i, satuan: { kg: 0.075, g: 75, gram: 75 } },
      { label: 'Kental manis', nama: /kental manis/i, satuan: { kg: 0.045, g: 45, gram: 45 }, opsional: true },
      { label: 'Kuning telur', nama: /telur/i, satuan: { kg: 0.02, g: 20, gram: 20, butir: 1, pcs: 1 } },
      { label: 'Perisa', nama: /perisa/i, satuan: { sdt: 0.25, ml: 1.25 }, opsional: true },
    ],
  },
};

export interface StokMaterial {
  kode: string;
  nama: string;
  jenis: 'bahan' | 'kemasan' | 'label' | 'perlengkapan';
  sisa: number;
  satuan: string;
}

export interface MaterialOtomatis extends StokMaterial {
  jumlah: number;
}

export const adaResep = (kodeProduk: string) => kodeProduk in RESEP;

/** Bahan dihitung dari produk jadi + reject; kemasan dan label dari produk jadi saja. */
export function hitungMaterial(kodeProduk: string, jadi: number, reject: number, stok: StokMaterial[]) {
  const baris: MaterialOtomatis[] = [];
  const masalah: string[] = [];
  const resep = RESEP[kodeProduk];
  if (!resep || !(jadi > 0)) return { baris, masalah };

  const tambah = (item: StokMaterial, total: number) => {
    // stok disimpan 2 desimal; dibulatkan ke atas
    const jumlah = Math.ceil(total * 100 - 1e-6) / 100;
    baris.push({ ...item, jumlah });
    if (jumlah > item.sisa) masalah.push(`${item.nama} kurang: perlu ${jumlah} ${item.satuan}, sisa ${item.sisa}.`);
  };

  for (const b of resep.bahan) {
    // kalau ada beberapa barang yang cocok, pakai yang sisanya paling banyak
    const item = stok.filter((s) => s.jenis === 'bahan' && b.nama.test(s.nama)).sort((x, y) => y.sisa - x.sisa)[0];
    const takaran = item && b.satuan[item.satuan.trim().toLowerCase()];
    if (item && takaran) tambah(item, takaran * (jadi + Math.max(reject, 0)));
    else if (!b.opsional) {
      masalah.push(item ? `Satuan ${item.nama} (${item.satuan}) tidak dikenali.` : `${b.label} belum ada di menu Bahan Baku.`);
    }
  }

  for (const jenis of ['kemasan', 'label'] as const) {
    const semua = stok.filter((s) => s.jenis === jenis);
    const item = semua.find((s) => resep.ukuran.test(s.nama)) ?? (semua.length === 1 ? semua[0] : undefined);
    if (item) tambah(item, jadi);
    else masalah.push(`Stok ${jenis} untuk ukuran ini tidak ditemukan.`);
  }

  return { baris, masalah };
}
