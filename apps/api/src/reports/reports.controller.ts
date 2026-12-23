import {
  Controller,
  Get,
  Param,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedGuard } from '../auth/guards/authenticated.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { toPdf, toXlsx } from './export';
import { ReportsService } from './reports.service';
import type { Filter } from './reports.service';

@Controller('reports')
@UseGuards(AuthenticatedGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('jejak/:kode')
  jejak(@Param('kode') kode: string) {
    return this.reports.jejak(kode);
  }

  @Get(':jenis')
  @Roles('ADMIN', 'PENGURUS', 'PEMBINA')
  async get(
    @Param('jenis') jenis: string,
    @Query() q: Filter & { format?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const report = await this.reports.build(jenis, q);
    if (q.format === 'xlsx' || q.format === 'pdf') {
      const xlsx = q.format === 'xlsx';
      res.set({
        'Content-Type': xlsx
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'application/pdf',
        'Content-Disposition': `attachment; filename="laporan-${jenis}.${q.format}"`,
      });
      return new StreamableFile(
        xlsx ? await toXlsx(report) : await toPdf(report),
      );
    }
    return report;
  }
}
