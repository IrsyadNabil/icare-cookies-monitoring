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
    if (!process.env.DATABASE_URL || process.env.USE_DEMO_DATA === 'true') {
      this.useDemoMode = true;
      this.logger.warn(
        'DATABASE_URL belum diatur. API berjalan dengan Contoh Data in-memory agar bisa langsung dicoba.',
      );
      return;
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