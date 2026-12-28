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
import { PerlengkapanService } from './perlengkapan.service';
import type {
  CreateMasterPerlengkapanDto,
  CreatePenyesuaianPerlengkapanDto,
  CreatePerlengkapanMasukDto,
  UpdateMasterPerlengkapanDto,
} from './perlengkapan.service';

@Controller('perlengkapan')
@UseGuards(AuthenticatedGuard, RolesGuard)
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
  @Roles('ADMIN')
  createMaster(@Body() dto: CreateMasterPerlengkapanDto) {
    return this.perlengkapanService.createMaster(dto);
  }

  @Patch('master/:kode')
  @Roles('ADMIN')
  updateMaster(
    @Param('kode') kode: string,
    @Body() dto: UpdateMasterPerlengkapanDto,
  ) {
    return this.perlengkapanService.updateMaster(kode, dto);
  }

  @Delete('master/:kode')
  @Roles('ADMIN')
  deleteMaster(@Param('kode') kode: string) {
    return this.perlengkapanService.deleteMaster(kode);
  }

  @Get('masuk')
  listMasuk() {
    return this.perlengkapanService.listMasuk();
  }

  @Post('masuk')
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  createMasuk(@Body() dto: CreatePerlengkapanMasukDto) {
    return this.perlengkapanService.createMasuk(dto);
  }

  @Delete('masuk/:id')
  @Roles('ADMIN', 'PENGURUS')
  deleteMasuk(@Param('id') id: string) {
    return this.perlengkapanService.deleteMasuk(Number(id));
  }

  @Get('penyesuaian')
  listPenyesuaian() {
    return this.perlengkapanService.listPenyesuaian();
  }

  @Post('penyesuaian')
  @Roles('ADMIN', 'PENGURUS')
  createPenyesuaian(@Body() dto: CreatePenyesuaianPerlengkapanDto) {
    return this.perlengkapanService.createPenyesuaian(dto);
  }

  @Delete('penyesuaian/:id')
  @Roles('ADMIN', 'PENGURUS')
  deletePenyesuaian(@Param('id') id: string) {
    return this.perlengkapanService.deletePenyesuaian(Number(id));
  }

  @Get('riwayat-pemakaian')
  listRiwayatPemakaian() {
    return this.perlengkapanService.listRiwayatPemakaian();
  }
}
