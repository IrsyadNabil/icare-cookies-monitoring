import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { BatchesModule } from './batches/batches.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { KemasanLabelModule } from './kemasan-label/kemasan-label.module';
import { OutflowsModule } from './outflows/outflows.module';
import { PerlengkapanModule } from './perlengkapan/perlengkapan.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProductsModule } from './products/products.module';
import { ReportsModule } from './reports/reports.module';
import { BahanBakuModule } from './bahan-baku/bahan-baku.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    ProductsModule,
    BatchesModule,
    PerlengkapanModule,
    DashboardModule,
    OutflowsModule,
    ReportsModule,
    BahanBakuModule,
    KemasanLabelModule,
    UsersModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
