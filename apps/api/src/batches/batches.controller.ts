import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AuthUser } from '@cookies/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedGuard } from '../auth/guards/authenticated.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { BatchesService } from './batches.service';

@UseGuards(AuthenticatedGuard, RolesGuard)
@Controller('batches')
export class BatchesController {
  constructor(private readonly batchesService: BatchesService) {}

  @Get()
  findAll(
    @Query('status') status?: string,
    @Query('kode_produk') kodeProduk?: string,
    @Query('batas_hari') batasHari?: string,
  ) {
    return this.batchesService.findAll({
      status,
      kode_produk: kodeProduk,
      batas_hari: batasHari !== undefined ? Number(batasHari) : undefined,
    });
  }

  @Get('expiring')
  findExpiring(@Query('batas_hari') batasHari?: string) {
    const parsed = batasHari !== undefined ? Number(batasHari) : undefined;
    return this.batchesService.findExpiring(
      parsed !== undefined && Number.isFinite(parsed) ? parsed : undefined,
    );
  }

  // Harus di atas ':kode_batch' supaya tidak dianggap kode batch
  @Get('kode-berikutnya')
  previewKodeBatch(@Query('tanggal') tanggal?: string) {
    return this.batchesService.previewKodeBatch(tanggal);
  }

  @Get(':kode_batch')
  findOne(
    @Param('kode_batch') kodeBatch: string,
    @Query('batas_hari') batasHari?: string,
  ) {
    const parsed = batasHari !== undefined ? Number(batasHari) : undefined;
    return this.batchesService.findOne(
      kodeBatch,
      parsed !== undefined && Number.isFinite(parsed) ? parsed : undefined,
    );
  }

  @Post()
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  create(@Body() body: unknown) {
    return this.batchesService.create(body);
  }

  @Post('banyak')
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  createBanyak(
    @Body('batches') batches: unknown,
    @Body('satu_batch_induk') satuBatchInduk?: boolean,
  ) {
    return this.batchesService.createBanyak(batches, {
      satuBatchInduk: Boolean(satuBatchInduk),
    });
  }

  @Patch(':kode_batch/hasil')
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  updateHasil(
    @Param('kode_batch') kodeBatch: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
  ) {
    return this.batchesService.updateHasil(kodeBatch, body, user.id);
  }

  @Post(':kode_batch/material')
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  addMaterial(
    @Param('kode_batch') kodeBatch: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
  ) {
    return this.batchesService.addMaterial(kodeBatch, body, user.id);
  }

  @Delete(':kode_batch')
  @Roles('ADMIN', 'PENGURUS')
  delete(@Param('kode_batch') kodeBatch: string, @CurrentUser() user: AuthUser) {
    return this.batchesService.delete(kodeBatch, user.id);
  }
}
