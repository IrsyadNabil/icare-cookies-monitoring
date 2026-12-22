import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { PerlengkapanModule } from '../perlengkapan/perlengkapan.module';

@Module({
  imports: [PerlengkapanModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
