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

    try {
      await this.$connect();
      this.useDemoMode = false;
      this.logger.log('Terhubung ke database PostgreSQL via Prisma.');
    } catch (error) {
      this.useDemoMode = true;
      this.logger.warn(
        `Gagal terhubung ke PostgreSQL (${error instanceof Error ? error.message : 'unknown'}). Beralih sementara ke Contoh Data in-memory.`,
      );
    }
  }

  async onModuleDestroy() {
    if (!this.useDemoMode) {
      await this.$disconnect();
    }
  }
}
