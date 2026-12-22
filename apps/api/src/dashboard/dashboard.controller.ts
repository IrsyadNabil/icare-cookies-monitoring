import { Controller, Get, Query } from '@nestjs/common';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  getDashboard(
    @Query('status') status?: string,
    @Query('produk') produk?: string,
    @Query('kategoriPerlengkapan') kategoriPerlengkapan?: string,
    @Query('warningDays') warningDays?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    return this.dashboardService.getDashboard({
      status,
      produk,
      kategoriPerlengkapan,
      warningDays: warningDays ? Number(warningDays) : undefined,
      referenceDate,
    });
  }

  @Get('notifications')
  getNotifications(
    @Query('warningDays') warningDays?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    return this.dashboardService.getNotifications({
      warningDays: warningDays ? Number(warningDays) : undefined,
      referenceDate,
    });
  }
}
