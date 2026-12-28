import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);
  public useDemoMode = false;

  async onModuleInit() {
    // Mode demo punya akun contoh yang passwordnya diketahui umum: hanya boleh diminta eksplisit.
    if (process.env.USE_DEMO_DATA === 'true') {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('USE_DEMO_DATA tidak boleh aktif di production.');
      }
      this.useDemoMode = true;
      this.logger.warn('API berjalan dengan Contoh Data in-memory (mode demo).');
      return;
    }
    if (!process.env.DATABASE_URL) {
      throw new Error(
        'DATABASE_URL belum diatur. Untuk mencoba tanpa database, set USE_DEMO_DATA=true.',
      );
    }

    // Sengaja tanpa fallback demo: kalau koneksi gagal, API berhenti dengan error
    await this.$connect();
    this.logger.log('Terhubung ke database PostgreSQL via Prisma.');
  }

  async onModuleDestroy() {
    if (!this.useDemoMode) {
      await this.$disconnect();
    }
  }
}