import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureSessionAndPassport } from './auth/session.config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: process.env.CORS_ORIGIN?.split(',') ?? ['http://localhost:3000'],
    credentials: true,
  });
  configureSessionAndPassport(app);
  await app.listen(process.env.PORT ?? 3001);
}
void bootstrap();
