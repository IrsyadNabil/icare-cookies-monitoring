import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
<<<<<<< HEAD
import { AuthModule } from './auth/auth.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { PerlengkapanModule } from './perlengkapan/perlengkapan.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [PrismaModule, AuthModule, PerlengkapanModule, DashboardModule],
=======
import { PrismaModule } from './prisma/prisma.module';
import { ProductsModule } from './products/products.module';
import { BatchesModule } from './batches/batches.module';
import { PerlengkapanModule } from './perlengkapan/perlengkapan.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { OutflowsModule } from './outflows/outflows.module';
import { ReportsModule } from './reports/reports.module';

@Module({
  imports: [
    PrismaModule,
    ProductsModule,
    BatchesModule,
    PerlengkapanModule,
    DashboardModule,
    OutflowsModule,
    ReportsModule,
  ],
>>>>>>> main
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
