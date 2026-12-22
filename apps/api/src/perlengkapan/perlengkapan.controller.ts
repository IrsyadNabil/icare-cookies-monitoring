import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { PerlengkapanService } from './perlengkapan.service';
import type {
  CreateMasterPerlengkapanDto,
  CreatePenyesuaianPerlengkapanDto,
  CreatePerlengkapanMasukDto,
  UpdateMasterPerlengkapanDto,
} from './perlengkapan.service';

@Controller('perlengkapan')
export class PerlengkapanController {
  constructor(private readonly perlengkapanService: PerlengkapanService) {}

  @Get()
  getMonitoring(
    @Query('kategori') kategori?: string,
    @Query('search') search?: string,
  ) {
    return this.perlengkapanService.getMonitoring({ kategori, search });
  }

  @Get('master')
  listMaster() {
    return this.perlengkapanService.listMaster();
  }

  @Post('master')
  createMaster(@Body() dto: CreateMasterPerlengkapanDto) {
    return this.perlengkapanService.createMaster(dto);
  }

  @Patch('master/:kode')
  updateMaster(
    @Param('kode') kode: string,
    @Body() dto: UpdateMasterPerlengkapanDto,
  ) {
    return this.perlengkapanService.updateMaster(kode, dto);
  }

  @Get('masuk')
  listMasuk() {
    return this.perlengkapanService.listMasuk();
  }

  @Post('masuk')
  createMasuk(@Body() dto: CreatePerlengkapanMasukDto) {
    return this.perlengkapanService.createMasuk(dto);
  }

  @Get('penyesuaian')
  listPenyesuaian() {
    return this.perlengkapanService.listPenyesuaian();
  }

  @Post('penyesuaian')
  createPenyesuaian(@Body() dto: CreatePenyesuaianPerlengkapanDto) {
    return this.perlengkapanService.createPenyesuaian(dto);
  }

  @Get('riwayat-pemakaian')
  listRiwayatPemakaian() {
    return this.perlengkapanService.listRiwayatPemakaian();
  }
}
