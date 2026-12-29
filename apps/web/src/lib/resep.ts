import type { TemplateMaterialItem } from './batches';

// Fallback resep bawaan (dipakai hanya jika data template dari server belum tersedia)
const RESEP_FALLBACK: Record<
  string,
  {
    ukuran: RegExp;
    bahan: {
      label: string;
      nama: RegExp;
      satuan: Record<string, number>;
      opsional?: boolean;
    }[];
  }
> = {
  'CKJ-250': {
    ukuran: /250\s*g/i,
    bahan: [
      { label: 'Tepung jagung', nama: /maizena|tepung jagung/i, satuan: { kg: 0.1, g: 100, gram: 100 } },
      { label: 'Gula', nama: /gula/i, satuan: { kg: 0.04, g: 40, gram: 40 } },
      { label: 'Margarin', nama: /margarin|butter/i, satuan: { kg: 0.04, g: 40, gram: 40 } },
      { label: 'Telur', nama: /telur/i, satuan: { kg: 0.03, g: 30, gram: 30, butir: 1, pcs: 1 } },
      { label: 'Topping choco chips', nama: /choco\s*chips/i, satuan: { kg: 0.02, g: 20, gram: 20 }, opsional: true },
    ],
  },
  'CKJ-500': {
    ukuran: /500\s*g/i,
    bahan: [
      { label: 'Tepung jagung', nama: /maizena|tepung jagung/i, satuan: { kg: 0.2, g: 200, gram: 200 } },
      { label: 'Gula', nama: /gula/i, satuan: { kg: 0.08, g: 80, gram: 80 } },
      { label: 'Margarin', nama: /margarin|butter/i, satuan: { kg: 0.08, g: 80, gram: 80 } },
      { label: 'Telur', nama: /telur/i, satuan: { kg: 0.06, g: 60, gram: 60, butir: 2, pcs: 2 } },
      { label: 'Topping choco chips', nama: /choco\s*chips/i, satuan: { kg: 0.04, g: 40, gram: 40 }, opsional: true },
    ],
  },
};

export interface StokMaterial {
  kode: string;
  nama: string;
  jenis: 'bahan' | 'kemasan' | 'label' | 'perlengkapan';
  sisa: number;
  stokLayakPakai?: number;
  stokKedaluwarsa?: number;
  satuan: string;
}

export interface MaterialOtomatis extends StokMaterial {
  jumlah: number;
}

export function adaResep(
  kodeProduk: string,
  templateMaterial?: TemplateMaterialItem[],
): boolean {
  if (templateMaterial !== undefined) {
    return templateMaterial.length > 0;
  }
  return kodeProduk in RESEP_FALLBACK;
}

/** Bahan dihitung dari produk jadi + reject; kemasan, label, & perlengkapan dari produk jadi. */
export function hitungMaterial(
  kodeProduk: string,
  jadi: number,
  reject: number,
  stok: StokMaterial[],
  templateMaterial?: TemplateMaterialItem[],
) {
  const baris: MaterialOtomatis[] = [];
  const masalah: string[] = [];
  if (!(jadi > 0)) return { baris, masalah };

  const tambah = (item: StokMaterial, total: number) => {
    // stok disimpan 2 desimal; dibulatkan ke atas agar pemakaian tidak kurang
    const jumlah = Math.ceil(total * 100 - 1e-6) / 100;
    baris.push({ ...item, jumlah });
    const sisaLayak = item.stokLayakPakai ?? item.sisa;
    const kedaluwarsa = item.stokKedaluwarsa ?? 0;
    if (jumlah > sisaLayak) {
      if (kedaluwarsa > 0 && sisaLayak <= 0) {
        masalah.push(
          `${item.nama} sudah kedaluwarsa (${kedaluwarsa} ${item.satuan}) dan tidak boleh dipakai untuk produksi. Pisahkan/buang stok kedaluwarsa lalu tambah stok baru.`,
        );
      } else if (kedaluwarsa > 0 && sisaLayak > 0) {
        masalah.push(
          `${item.nama} layak pakai tidak cukup: perlu ${jumlah} ${item.satuan}, layak pakai ${sisaLayak} ${item.satuan} (${kedaluwarsa} ${item.satuan} sudah kedaluwarsa).`,
        );
      } else {
        masalah.push(
          `${item.nama} kurang: perlu ${jumlah} ${item.satuan}, sisa ${item.sisa}.`,
        );
      }
    }
  };

  // Prioritaskan template dari database (diatur di halaman Varian Produk)
  if (templateMaterial !== undefined) {
    for (const tpl of templateMaterial) {
      const item = stok.find(
        (s) => s.jenis === tpl.jenis && s.kode === tpl.kode_material,
      );
      if (!item) {
        masalah.push(
          `Material ${tpl.kode_material} (${tpl.jenis}) pada template belum tersedia di master stok.`,
        );
        continue;
      }
      const pengali =
        tpl.jenis === 'bahan' ? jadi + Math.max(reject, 0) : jadi;
      tambah(item, tpl.jumlah_per_pcs * pengali);
    }
    return { baris, masalah };
  }

  // Fallback jika template belum dikirim server
  const resep = RESEP_FALLBACK[kodeProduk];
  if (!resep) return { baris, masalah };

  for (const b of resep.bahan) {
    const item = stok
      .filter((s) => s.jenis === 'bahan' && b.nama.test(s.nama))
      .sort((x, y) => y.sisa - x.sisa)[0];
    const takaran = item && b.satuan[item.satuan.trim().toLowerCase()];
    if (item && takaran) tambah(item, takaran * (jadi + Math.max(reject, 0)));
    else if (!b.opsional) {
      masalah.push(
        item
          ? `Satuan ${item.nama} (${item.satuan}) tidak dikenali.`
          : `${b.label} belum ada di menu Bahan Baku.`,
      );
    }
  }

  for (const jenis of ['kemasan', 'label'] as const) {
    const semua = stok.filter((s) => s.jenis === jenis);
    const item =
      semua.find((s) => resep.ukuran.test(s.nama)) ??
      (semua.length === 1 ? semua[0] : undefined);
    if (item) tambah(item, jadi);
    else masalah.push(`Stok ${jenis} untuk ukuran ini tidak ditemukan.`);
  }

  return { baris, masalah };
}
