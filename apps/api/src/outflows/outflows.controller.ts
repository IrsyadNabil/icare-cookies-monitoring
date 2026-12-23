import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedGuard } from '../auth/guards/authenticated.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OutflowsService } from './outflows.service';
import type { CreateOutflowDto } from './outflows.service';

@UseGuards(AuthenticatedGuard, RolesGuard)
@Controller('outflows')
export class OutflowsController {
  constructor(private readonly outflows: OutflowsService) {}

  @Get('batches')
  batches(@Query('tanggal_acuan') acuan?: string) {
    return this.outflows.listBatches(acuan);
  }

  @Get()
  list(
    @Query('kode_batch') kode_batch?: string,
    @Query('tujuan') tujuan?: string,
  ) {
    return this.outflows.list({ kode_batch, tujuan });
  }

  @Post()
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  create(@Body() dto: CreateOutflowDto) {
    return this.outflows.create(dto);
  }
}
