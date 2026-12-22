import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { OutflowsService } from './outflows.service';
import type { CreateOutflowDto } from './outflows.service';

// TODO(Albert): batasi POST ke Operator dan Pengurus setelah guard peran tersedia.
@Controller('outflows')
export class OutflowsController {
  constructor(private readonly outflows: OutflowsService) {}

  @Get('batches')
  batches(@Query('tanggal_acuan') acuan?: string) {
    return this.outflows.listBatches(acuan);
  }

  @Get()
  list(@Query('kode_batch') kode_batch?: string, @Query('tujuan') tujuan?: string) {
    return this.outflows.list({ kode_batch, tujuan });
  }

  @Post()
  create(@Body() dto: CreateOutflowDto) {
    return this.outflows.create(dto);
  }
}
