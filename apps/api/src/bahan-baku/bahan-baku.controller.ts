import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type {
  CreateBahanMasukDto,
  CreateMasterBahanDto,
  CreatePenyesuaianBahanDto,
  UpdateMasterBahanDto,
  UserRole,
} from './bahan-baku.dto';
import { BahanBakuService } from './bahan-baku.service';

@Controller('bahan-baku')
export class BahanBakuController {
  constructor(private readonly bahanBakuService: BahanBakuService) {}

  private parseRole(roleHeader?: string): UserRole | null {
    if (!roleHeader) return null;
    const upper = roleHeader.trim().toUpperCase();
    if (
      upper === 'ADMIN' ||
      upper === 'OPERATOR' ||
      upper === 'PENGURUS' ||
      upper === 'PEMBINA'
    ) {
      return upper;
    }
    return null;
  }

  private parseUserId(userIdHeader?: string): number | undefined {
    if (!userIdHeader) return undefined;
    const parsed = Number(userIdHeader);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
  }

  private assertRole(roleHeader: string | undefined, allowed: UserRole[]) {
    const role = this.parseRole(roleHeader);
    if (!role) return; // Kompatibel sebelum Passport auth guard aktif
    if (!allowed.includes(role)) {
      throw new ForbiddenException(
        `Peran ${role} tidak memiliki hak akses untuk tindakan ini.`,
      );
    }
  }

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
  createMaster(
    @Body() dto: CreateMasterBahanDto,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    this.assertRole(role, ['ADMIN']);
    return this.bahanBakuService.createMaster(
      dto,
      this.parseUserId(userId) ?? 1,
    );
  }

  @Patch('master/:kode')
  updateMaster(
    @Param('kode') kode: string,
    @Body() dto: UpdateMasterBahanDto,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    this.assertRole(role, ['ADMIN']);
    return this.bahanBakuService.updateMaster(
      kode,
      dto,
      this.parseUserId(userId) ?? 1,
    );
  }

  @Delete('master/:kode')
  deleteMaster(
    @Param('kode') kode: string,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    this.assertRole(role, ['ADMIN']);
    return this.bahanBakuService.deleteMaster(
      kode,
      this.parseUserId(userId) ?? 1,
    );
  }

  @Get('masuk')
  listMasuk(@Query('kode_bahan') kodeBahan?: string) {
    return this.bahanBakuService.listMasuk(kodeBahan);
  }

  @Post('masuk')
  createMasuk(
    @Body() dto: CreateBahanMasukDto,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    this.assertRole(role, ['ADMIN', 'OPERATOR', 'PENGURUS']);
    return this.bahanBakuService.createMasuk({
      ...dto,
      dicatat_oleh: dto.dicatat_oleh ?? this.parseUserId(userId) ?? 2,
    });
  }

  @Delete('masuk/:id')
  deleteMasuk(
    @Param('id', ParseIntPipe) id: number,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    this.assertRole(role, ['ADMIN', 'PENGURUS']);
    return this.bahanBakuService.deleteMasuk(
      id,
      this.parseUserId(userId) ?? 1,
    );
  }

  @Get('penyesuaian')
  listPenyesuaian(@Query('kode_bahan') kodeBahan?: string) {
    return this.bahanBakuService.listPenyesuaian(kodeBahan);
  }

  @Post('penyesuaian')
  createPenyesuaian(
    @Body() dto: CreatePenyesuaianBahanDto,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    this.assertRole(role, ['ADMIN', 'PENGURUS']);
    return this.bahanBakuService.createPenyesuaian({
      ...dto,
      dicatat_oleh: dto.dicatat_oleh ?? this.parseUserId(userId) ?? 3,
    });
  }

  @Delete('penyesuaian/:id')
  deletePenyesuaian(
    @Param('id', ParseIntPipe) id: number,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    this.assertRole(role, ['ADMIN', 'PENGURUS']);
    return this.bahanBakuService.deletePenyesuaian(
      id,
      this.parseUserId(userId) ?? 1,
    );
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
