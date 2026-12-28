import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { provisionAdmin } from './provision-admin';

// Baca .env di root project; environment variable yang sudah ada tidak ditimpa.
try {
  process.loadEnvFile(resolve(__dirname, '../.env'));
} catch {
  // Tidak ada file .env
}

const prisma = new PrismaClient();

provisionAdmin(prisma)
  .then(({ created }) => {
    console.log(
      created
        ? 'Akun ADMIN pertama berhasil dibuat.'
        : 'Sudah ada ADMIN aktif. Tidak ada akun yang dibuat atau diubah.',
    );
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
