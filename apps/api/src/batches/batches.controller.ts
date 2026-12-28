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
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedGuard } from '../auth/guards/authenticated.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { BatchesService } from './batches.service';

@Controller('batches')
@UseGuards(AuthenticatedGuard, RolesGuard)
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

  @Patch(':kode_batch/hasil')
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  updateHasil(@Param('kode_batch') kodeBatch: string, @Body() body: unknown) {
    return this.batchesService.updateHasil(kodeBatch, body);
  }

  @Delete(':kode_batch')
  @Roles('ADMIN', 'PENGURUS')
  delete(@Param('kode_batch') kodeBatch: string) {
    return this.batchesService.delete(kodeBatch);
  }
}
