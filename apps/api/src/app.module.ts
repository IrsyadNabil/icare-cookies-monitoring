import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { PerlengkapanModule } from './perlengkapan/perlengkapan.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { OutflowsModule } from './outflows/outflows.module';
import { ReportsModule } from './reports/reports.module';
import { BahanBakuModule } from './bahan-baku/bahan-baku.module';

@Module({
  imports: [
    PrismaModule,
    PerlengkapanModule,
    DashboardModule,
    OutflowsModule,
    ReportsModule,
    BahanBakuModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
