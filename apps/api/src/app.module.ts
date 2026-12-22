import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { PerlengkapanModule } from './perlengkapan/perlengkapan.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [PrismaModule, AuthModule, PerlengkapanModule, DashboardModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
