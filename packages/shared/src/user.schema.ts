import { z } from 'zod';
import { PERAN, type AuthUser, type PeranType } from './auth.schema';

export const createUserSchema = z.object({
  nama: z
    .string()
    .trim()
    .min(2, 'Nama lengkap minimal 2 karakter')
    .max(100, 'Nama lengkap maksimal 100 karakter'),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Username minimal 3 karakter')
    .max(50, 'Username maksimal 50 karakter')
    .regex(
      /^[a-z0-9._-]+$/,
      'Username hanya boleh huruf kecil, angka, titik (.), garis bawah (_), atau tanda hubung (-)',
    ),
  password: z
    .string()
    .min(6, 'Kata sandi minimal 6 karakter')
    .max(128, 'Kata sandi maksimal 128 karakter')
    .refine(
      (val) => val.trim().length >= 6,
      'Kata sandi minimal 6 karakter dan tidak boleh hanya berisi spasi',
    ),
  peran: z.enum(PERAN, {
    errorMap: () => ({ message: 'Peran tidak valid' }),
  }),
  status_aktif: z.boolean().optional().default(true),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  nama: z
    .string()
    .trim()
    .min(2, 'Nama lengkap minimal 2 karakter')
    .max(100, 'Nama lengkap maksimal 100 karakter')
    .optional(),
  peran: z
    .enum(PERAN, {
      errorMap: () => ({ message: 'Peran tidak valid' }),
    })
    .optional(),
  status_aktif: z.boolean().optional(),
  password: z
    .string()
    .max(128, 'Kata sandi maksimal 128 karakter')
    .refine(
      (val) => val === '' || val.trim().length >= 6,
      'Kata sandi baru minimal 6 karakter dan tidak boleh hanya berisi spasi',
    )
    .optional(),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export type ManagedUser = AuthUser;

export interface UserActivityLog {
  id: number;
  waktu: string;
  pengguna: number;
  nama_pengguna: string;
  peran_pengguna: PeranType | null;
  aksi: string;
  data_lama: Record<string, unknown> | null;
  data_baru: Record<string, unknown> | null;
}
