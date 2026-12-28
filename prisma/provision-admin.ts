import type { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createUserSchema } from '@cookies/shared';

const MIN_PANJANG_PASSWORD = 12;
// Samakan dengan AuthService.BCRYPT_SALT_ROUNDS.
const BCRYPT_SALT_ROUNDS = 12;

/**
 * Membuat akun ADMIN pertama dari INITIAL_ADMIN_USERNAME dan INITIAL_ADMIN_PASSWORD.
 * Kalau sudah ada ADMIN aktif, tidak ada yang dibuat atau diubah.
 */
export async function provisionAdmin(
  prisma: Pick<PrismaClient, 'pengguna'>,
  env: Record<string, string | undefined> = process.env,
): Promise<{ id: number; created: boolean }> {
  const admin = await prisma.pengguna.findFirst({
    where: { peran: 'ADMIN', status_aktif: true, deleted_at: null },
    orderBy: { id: 'asc' },
  });
  if (admin) return { id: admin.id, created: false };

  const username = env.INITIAL_ADMIN_USERNAME?.trim();
  const password = env.INITIAL_ADMIN_PASSWORD;
  if (!username || !password) {
    throw new Error(
      'INITIAL_ADMIN_USERNAME dan INITIAL_ADMIN_PASSWORD wajib diisi untuk membuat ADMIN pertama.',
    );
  }
  // bcrypt hanya memakai 72 byte pertama.
  if (
    password.length < MIN_PANJANG_PASSWORD ||
    Buffer.byteLength(password) > 72
  ) {
    throw new Error(
      `INITIAL_ADMIN_PASSWORD harus minimal ${MIN_PANJANG_PASSWORD} karakter dan maksimal 72 byte.`,
    );
  }
  const input = createUserSchema.parse({
    nama: 'Admin Aplikasi',
    username,
    password,
    peran: 'ADMIN',
  });

  const terpakai = await prisma.pengguna.findUnique({
    where: { username: input.username },
  });
  if (terpakai) {
    throw new Error(
      `Username "${input.username}" sudah dipakai akun lain. Akun itu tidak diubah; pilih username lain.`,
    );
  }

  const created = await prisma.pengguna.create({
    data: {
      nama: input.nama,
      username: input.username,
      password_hash: await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS),
      peran: 'ADMIN',
      status_aktif: true,
    },
  });
  return { id: created.id, created: true };
}
