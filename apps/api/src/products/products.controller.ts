import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthUser } from '@cookies/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedGuard } from '../auth/guards/authenticated.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ProductsService } from './products.service';

@UseGuards(AuthenticatedGuard, RolesGuard)
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  findAll() {
    return this.productsService.findAll();
  }

  @Get(':kode_produk')
  findOne(@Param('kode_produk') kodeProduk: string) {
    return this.productsService.findOne(kodeProduk);
  }

  @Post()
  @Roles('ADMIN')
  create(@Body() body: unknown, @CurrentUser() user: AuthUser) {
    return this.productsService.create(body, user.id);
  }

  @Patch(':kode_produk')
  @Roles('ADMIN')
  update(
    @Param('kode_produk') kodeProduk: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
  ) {
    return this.productsService.update(kodeProduk, body, user.id);
  }

  @Delete(':kode_produk')
  @Roles('ADMIN')
  delete(
    @Param('kode_produk') kodeProduk: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.productsService.delete(kodeProduk, user.id);
  }
}
