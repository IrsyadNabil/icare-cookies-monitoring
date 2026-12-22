import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { PerlengkapanModule } from './perlengkapan/perlengkapan.module';
import { DashboardModule } from './dashboard/dashboard.module';

@Module({
  imports: [PrismaModule, PerlengkapanModule, DashboardModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
