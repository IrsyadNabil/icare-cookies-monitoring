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
import { PerlengkapanService } from './perlengkapan.service';
import type {
  CreateMasterPerlengkapanDto,
  CreatePenyesuaianPerlengkapanDto,
  CreatePerlengkapanMasukDto,
  UpdateMasterPerlengkapanDto,
} from './perlengkapan.service';

@UseGuards(AuthenticatedGuard, RolesGuard)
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
  @Roles('ADMIN')
  createMaster(
    @Body() dto: CreateMasterPerlengkapanDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.perlengkapanService.createMaster(dto, user.id);
  }

  @Patch('master/:kode')
  @Roles('ADMIN')
  updateMaster(
    @Param('kode') kode: string,
    @Body() dto: UpdateMasterPerlengkapanDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.perlengkapanService.updateMaster(kode, dto, user.id);
  }

  @Delete('master/:kode')
  @Roles('ADMIN')
  deleteMaster(
    @Param('kode') kode: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.perlengkapanService.deleteMaster(kode, user.id);
  }

  @Get('masuk')
  listMasuk() {
    return this.perlengkapanService.listMasuk();
  }

  @Post('masuk')
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  createMasuk(
    @Body() dto: CreatePerlengkapanMasukDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.perlengkapanService.createMasuk({
      ...dto,
      dicatat_oleh: user.id,
    });
  }

  @Delete('masuk/:id')
  @Roles('ADMIN', 'PENGURUS')
  deleteMasuk(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.perlengkapanService.deleteMasuk(Number(id), user.id);
  }

  @Get('penyesuaian')
  listPenyesuaian() {
    return this.perlengkapanService.listPenyesuaian();
  }

  @Post('penyesuaian')
  @Roles('ADMIN', 'PENGURUS')
  createPenyesuaian(
    @Body() dto: CreatePenyesuaianPerlengkapanDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.perlengkapanService.createPenyesuaian({
      ...dto,
      dicatat_oleh: user.id,
    });
  }

  @Delete('penyesuaian/:id')
  @Roles('ADMIN', 'PENGURUS')
  deletePenyesuaian(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.perlengkapanService.deletePenyesuaian(Number(id), user.id);
  }

  @Get('riwayat-pemakaian')
  listRiwayatPemakaian() {
    return this.perlengkapanService.listRiwayatPemakaian();
  }

  @Get('logs')
  listLogAktivitas() {
    return this.perlengkapanService.listLogAktivitas();
  }
}
