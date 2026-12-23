import { Body, Controller, Get, Headers, Param, Post, UseGuards, Delete, Patch } from '@nestjs/common';
import type { AuthUser } from '@cookies/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedGuard } from '../auth/guards/authenticated.guard';
import { KemasanLabelService } from './kemasan-label.service';
import type {
  CreateAdjustmentDto,
  UpdateMasterDto,
  CreateMasterKemasanDto,
  CreateMasterLabelDto,
  CreateReceiptDto,
  UserRole,
} from './kemasan-label.service';

@Controller('kemasan-label')
export class KemasanLabelController {
  constructor(private readonly service: KemasanLabelService) {}

  private parseRole(headerRole?: string): UserRole {
    const upper = (headerRole || 'PENGURUS').toUpperCase();
    if (upper === 'ADMIN' || upper === 'PENGURUS' || upper === 'OPERATOR' || upper === 'PEMBINA') {
      return upper;
    }
    return 'PEMBINA';
  }

  @Get('stock')
  getStock() {
    return this.service.getStockSummary();
  }

  @Get('history/:jenis/:kode')
  getHistory(@Param('jenis') jenis: string, @Param('kode') kode: string) {
    return this.service.getHistory(jenis === 'label' ? 'label' : 'kemasan', kode);
  }

  @Get('reconciliation')
  getReconciliation() {
    return this.service.getReconciliation();
  }

  @Post('master/kemasan')
  createMasterKemasan(
    @Headers('x-user-role') role: string | undefined,
    @Body() dto: CreateMasterKemasanDto,
  ) {
    return this.service.createMasterKemasan(this.parseRole(role), dto);
  }

  @Post('master/label')
  createMasterLabel(
    @Headers('x-user-role') role: string | undefined,
    @Body() dto: CreateMasterLabelDto,
  ) {
    return this.service.createMasterLabel(this.parseRole(role), dto);
  }

  @Patch('master/:jenis/:kode')
  @UseGuards(AuthenticatedGuard)
  updateMaster(
    @Param('jenis') jenis: 'kemasan' | 'label',
    @Param('kode') kode: string,
    @Body() dto: UpdateMasterDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.updateMaster(jenis, kode, dto, user);
  }

  @Delete('master/:jenis/:kode')
  @UseGuards(AuthenticatedGuard)
  deleteMaster(
    @Param('jenis') jenis: 'kemasan' | 'label',
    @Param('kode') kode: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.deleteMaster(jenis, kode, user);
  }

  @Post('receipts')
  @UseGuards(AuthenticatedGuard)
  createReceipt(
    @Headers('x-user-role') role: string | undefined,
    @Body() dto: CreateReceiptDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.createReceipt(this.parseRole(role), dto, user);
  }

  @Post('adjustments')
  @UseGuards(AuthenticatedGuard)
  createAdjustment(
    @Headers('x-user-role') role: string | undefined,
    @Body() dto: CreateAdjustmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.createAdjustment(this.parseRole(role), dto, user);
  }
}