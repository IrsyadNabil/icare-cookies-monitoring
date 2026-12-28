import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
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
  UserRole,
} from './bahan-baku.dto';
import { BahanBakuService } from './bahan-baku.service';

@UseGuards(AuthenticatedGuard, RolesGuard)
@Controller('bahan-baku')
export class BahanBakuController {
  constructor(private readonly bahanBakuService: BahanBakuService) {}

  private resolveActor(actor?: AuthUser | string): {
    role: UserRole | null;
    userId?: number;
  } {
    if (!actor) return { role: null };
    if (typeof actor === 'string') {
      const upper = actor.trim().toUpperCase();
      if (
        upper === 'ADMIN' ||
        upper === 'OPERATOR' ||
        upper === 'PENGURUS' ||
        upper === 'PEMBINA'
      ) {
        return { role: upper };
      }
      return { role: null };
    }
    return { role: actor.peran, userId: actor.id };
  }

  private assertRole(actor: AuthUser | string | undefined, allowed: UserRole[]) {
    const { role } = this.resolveActor(actor);
    if (!role) return;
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
  @Roles('ADMIN')
  createMaster(
    @Body() dto: CreateMasterBahanDto,
    @CurrentUser() user?: AuthUser | string,
  ) {
    this.assertRole(user, ['ADMIN']);
    const { userId } = this.resolveActor(user);
    return this.bahanBakuService.createMaster(dto, userId ?? 1);
  }

  @Patch('master/:kode')
  @Roles('ADMIN')
  updateMaster(
    @Param('kode') kode: string,
    @Body() dto: UpdateMasterBahanDto,
    @CurrentUser() user?: AuthUser | string,
  ) {
    this.assertRole(user, ['ADMIN']);
    const { userId } = this.resolveActor(user);
    return this.bahanBakuService.updateMaster(kode, dto, userId ?? 1);
  }

  @Delete('master/:kode')
  @Roles('ADMIN')
  deleteMaster(
    @Param('kode') kode: string,
    @CurrentUser() user?: AuthUser | string,
  ) {
    this.assertRole(user, ['ADMIN']);
    const { userId } = this.resolveActor(user);
    return this.bahanBakuService.deleteMaster(kode, userId ?? 1);
  }

  @Get('masuk')
  listMasuk(@Query('kode_bahan') kodeBahan?: string) {
    return this.bahanBakuService.listMasuk(kodeBahan);
  }

  @Post('masuk')
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  createMasuk(
    @Body() dto: CreateBahanMasukDto,
    @CurrentUser() user?: AuthUser | string,
  ) {
    this.assertRole(user, ['ADMIN', 'OPERATOR', 'PENGURUS']);
    const { userId } = this.resolveActor(user);
    return this.bahanBakuService.createMasuk({
      ...dto,
      dicatat_oleh: userId ?? dto.dicatat_oleh ?? 2,
    });
  }

  @Delete('masuk/:id')
  @Roles('ADMIN', 'PENGURUS')
  deleteMasuk(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user?: AuthUser | string,
  ) {
    this.assertRole(user, ['ADMIN', 'PENGURUS']);
    const { userId } = this.resolveActor(user);
    return this.bahanBakuService.deleteMasuk(id, userId ?? 1);
  }

  @Get('penyesuaian')
  listPenyesuaian(@Query('kode_bahan') kodeBahan?: string) {
    return this.bahanBakuService.listPenyesuaian(kodeBahan);
  }

  @Post('penyesuaian')
  @Roles('ADMIN', 'PENGURUS')
  createPenyesuaian(
    @Body() dto: CreatePenyesuaianBahanDto,
    @CurrentUser() user?: AuthUser | string,
  ) {
    this.assertRole(user, ['ADMIN', 'PENGURUS']);
    const { userId } = this.resolveActor(user);
    return this.bahanBakuService.createPenyesuaian({
      ...dto,
      dicatat_oleh: userId ?? dto.dicatat_oleh ?? 3,
    });
  }

  @Delete('penyesuaian/:id')
  @Roles('ADMIN', 'PENGURUS')
  deletePenyesuaian(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user?: AuthUser | string,
  ) {
    this.assertRole(user, ['ADMIN', 'PENGURUS']);
    const { userId } = this.resolveActor(user);
    return this.bahanBakuService.deletePenyesuaian(id, userId ?? 1);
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
