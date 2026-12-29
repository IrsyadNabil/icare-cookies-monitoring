import { NestFactory } from '@nestjs/core';
import { resolve } from 'node:path';
import { AppModule } from './app.module';
import { configureSessionAndPassport } from './auth/session.config';

// Baca .env di root project (apps/api/dist -> root)
try {
  process.loadEnvFile(resolve(__dirname, '../../../.env'));
} catch {
  // Tidak ada file .env: pakai environment variable yang sudah ada
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: process.env.CORS_ORIGIN?.split(',') ?? ['http://localhost:3000'],
    credentials: true,
  });
  configureSessionAndPassport(app);
  // Tutup koneksi Redis dan database saat proses dihentikan
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3001);
}
bootstrap();
// void bootstrap();
