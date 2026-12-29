import { z } from 'zod';

export const PERAN = ['ADMIN', 'OPERATOR', 'PENGURUS', 'PEMBINA'] as const;

export type PeranType = (typeof PERAN)[number];

export const PERAN_LABELS: Record<PeranType, string> = {
  ADMIN: 'Admin',
  OPERATOR: 'Operator Produksi',
  PENGURUS: 'Pengurus',
  PEMBINA: 'Pembina',
};

export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Username wajib diisi')
    .max(50, 'Username maksimal 50 karakter'),
  password: z
    .string()
    .min(1, 'Kata sandi wajib diisi')
    .max(128, 'Kata sandi maksimal 128 karakter'),
});

export type LoginInput = z.infer<typeof loginSchema>;

export interface AuthUser {
  id: number;
  nama: string;
  username: string;
  peran: PeranType;
  status_aktif: boolean;
}
