import { z } from 'zod';

// 1 pcs cookies = 10 gram
export const GRAM_PER_PCS = 10;
export const PCS_PER_RESEP = 70;

const POLA_BERAT = /(\d+(?:[.,]\d+)?)\s*(kg|gram|gr|g)\b/i;

/** "Pouch 100 g" -> 100. null kalau nama tidak memuat berat. */
export function gramDariNama(nama: string): number | null {
  const cocok = nama.match(POLA_BERAT);
  if (!cocok) return null;
  const angka = Number(cocok[1].replace(',', '.'));
  const gram = cocok[2].toLowerCase() === 'kg' ? angka * 1000 : angka;
  return gram > 0 ? gram : null;
}

export function namaTanpaBerat(nama: string): string {
  return nama.replace(POLA_BERAT, '').replace(/\s+/g, ' ').trim();
}

export function pcsPerKemasan(nama: string): number | null {
  const gram = gramDariNama(nama);
  return gram === null ? null : Math.ceil(gram / GRAM_PER_PCS);
}

/** "Kemasan 250 g" -> "250G", "Kemasan 1 kg" -> "1KG". */
export function formatSuffixUkuran(nama: string): string | null {
  const gram = gramDariNama(nama);
  if (gram === null) return null;
  if (gram >= 1000 && gram % 1000 === 0) {
    return `${gram / 1000}KG`;
  }
  return `${Math.round(gram)}G`;
}
