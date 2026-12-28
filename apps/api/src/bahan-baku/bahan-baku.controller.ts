import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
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
import type {
  CreateBahanMasukDto,
  CreateMasterBahanDto,
  CreatePenyesuaianBahanDto,
  UpdateMasterBahanDto,
} from './bahan-baku.dto';
import { BahanBakuService } from './bahan-baku.service';

@UseGuards(AuthenticatedGuard, RolesGuard)
@Controller('bahan-baku')
export class BahanBakuController {
  constructor(private readonly bahanBakuService: BahanBakuService) {}

  @Get()
  getMonitoring(
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('warningDays') warningDays?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    return this.bahanBakuService.getMonitoring({
      status,
      search,
      warningDays: warningDays ? Number(warningDays) : undefined,
      referenceDate,
    });
  }

  @Get('master')
  listMaster() {
    return this.bahanBakuService.listMaster();
  }

  @Post('master')
  @Roles('ADMIN')
  createMaster(
    @Body() dto: CreateMasterBahanDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bahanBakuService.createMaster(dto, user.id);
  }

  @Patch('master/:kode')
  @Roles('ADMIN')
  updateMaster(
    @Param('kode') kode: string,
    @Body() dto: UpdateMasterBahanDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bahanBakuService.updateMaster(kode, dto, user.id);
  }

  @Delete('master/:kode')
  @Roles('ADMIN')
  deleteMaster(@Param('kode') kode: string, @CurrentUser() user: AuthUser) {
    return this.bahanBakuService.deleteMaster(kode, user.id);
  }

  @Get('masuk')
  listMasuk(@Query('kode_bahan') kodeBahan?: string) {
    return this.bahanBakuService.listMasuk(kodeBahan);
  }

  @Post('masuk')
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  createMasuk(
    @Body() dto: CreateBahanMasukDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bahanBakuService.createMasuk({
      ...dto,
      dicatat_oleh: user.id,
    });
  }

  @Delete('masuk/:id')
  @Roles('ADMIN', 'PENGURUS')
  deleteMasuk(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bahanBakuService.deleteMasuk(id, user.id);
  }

  @Get('penyesuaian')
  listPenyesuaian(@Query('kode_bahan') kodeBahan?: string) {
    return this.bahanBakuService.listPenyesuaian(kodeBahan);
  }

  @Post('penyesuaian')
  @Roles('ADMIN', 'PENGURUS')
  createPenyesuaian(
    @Body() dto: CreatePenyesuaianBahanDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bahanBakuService.createPenyesuaian({
      ...dto,
      dicatat_oleh: user.id,
    });
  }

  @Delete('penyesuaian/:id')
  @Roles('ADMIN', 'PENGURUS')
  deletePenyesuaian(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bahanBakuService.deletePenyesuaian(id, user.id);
  }

  @Get('riwayat-pemakaian')
  listRiwayatPemakaian(@Query('kode_bahan') kodeBahan?: string) {
    return this.bahanBakuService.listRiwayatPemakaian(kodeBahan);
  }

  @Get('log-aktivitas')
  listLogAktivitas() {
    return this.bahanBakuService.listLogAktivitas();
  }

  @Get(':kode/detail')
  getDetail(
    @Param('kode') kode: string,
    @Query('warningDays') warningDays?: string,
    @Query('referenceDate') referenceDate?: string,
  ) {
    return this.bahanBakuService.getDetail(kode, {
      warningDays: warningDays ? Number(warningDays) : undefined,
      referenceDate,
    });
  }
}
