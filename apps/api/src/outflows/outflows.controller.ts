import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import type { AuthUser } from '@cookies/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedGuard } from '../auth/guards/authenticated.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OutflowsService } from './outflows.service';
import type { CreateOutflowDto } from './outflows.service';

@Controller('outflows')
@UseGuards(AuthenticatedGuard, RolesGuard)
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
  create(@Body() dto: CreateOutflowDto, @CurrentUser() user: AuthUser) {
    return this.outflows.create(dto, user.id);
  }
}
