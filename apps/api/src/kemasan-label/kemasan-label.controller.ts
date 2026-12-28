import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthUser } from '@cookies/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedGuard } from '../auth/guards/authenticated.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { KemasanLabelService } from './kemasan-label.service';
import type {
  CreateAdjustmentDto,
  CreateMasterKemasanDto,
  CreateMasterLabelDto,
  CreateReceiptDto,
  ItemType,
  UpdateMasterDto,
} from './kemasan-label.service';

@UseGuards(AuthenticatedGuard, RolesGuard)
@Controller('kemasan-label')
export class KemasanLabelController {
  constructor(private readonly service: KemasanLabelService) {}

  private parseJenis(jenis: string): ItemType {
    if (jenis === 'kemasan' || jenis === 'label') return jenis;
    throw new BadRequestException('Jenis item harus kemasan atau label.');
  }

  @Get('stock')
  getStock() {
    return this.service.getStockSummary();
  }

  @Get('history/:jenis/:kode')
  getHistory(@Param('jenis') jenis: string, @Param('kode') kode: string) {
    return this.service.getHistory(
      jenis === 'label' ? 'label' : 'kemasan',
      kode,
    );
  }

  @Get('reconciliation')
  getReconciliation() {
    return this.service.getReconciliation();
  }

  @Post('master/kemasan')
  @Roles('ADMIN')
  createMasterKemasan(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateMasterKemasanDto,
  ) {
    return this.service.createMasterKemasan(user.peran, dto);
  }

  @Post('master/label')
  @Roles('ADMIN')
  createMasterLabel(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateMasterLabelDto,
  ) {
    return this.service.createMasterLabel(user.peran, dto);
  }

  @Patch('master/:jenis/:kode')
  @Roles('ADMIN')
  updateMaster(
    @Param('jenis') jenis: 'kemasan' | 'label',
    @Param('kode') kode: string,
    @Body() dto: UpdateMasterDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.updateMaster(jenis, kode, dto, user);
  }

  @Delete('master/:jenis/:kode')
  @Roles('ADMIN')
  deleteMaster(
    @Param('jenis') jenis: 'kemasan' | 'label',
    @Param('kode') kode: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.deleteMaster(jenis, kode, user);
  }

  @Post('receipts')
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  createReceipt(
    @Body() dto: CreateReceiptDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.createReceipt(user.peran, dto, user);
  }

  @Delete('receipts/:jenis/:id')
  @Roles('ADMIN', 'PENGURUS')
  deleteReceipt(
    @Param('jenis') jenis: string,
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.deleteReceipt(
      user.peran,
      this.parseJenis(jenis),
      id,
      user,
    );
  }

  @Post('adjustments')
  @Roles('ADMIN', 'PENGURUS')
  createAdjustment(
    @Body() dto: CreateAdjustmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.createAdjustment(user.peran, dto, user);
  }

  @Delete('adjustments/:jenis/:id')
  @Roles('ADMIN', 'PENGURUS')
  deleteAdjustment(
    @Param('jenis') jenis: string,
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.deleteAdjustment(
      user.peran,
      this.parseJenis(jenis),
      id,
      user,
    );
  }
}
