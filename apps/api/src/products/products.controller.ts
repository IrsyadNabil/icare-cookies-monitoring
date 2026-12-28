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
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedGuard } from '../auth/guards/authenticated.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ProductsService } from './products.service';

@Controller('products')
@UseGuards(AuthenticatedGuard, RolesGuard)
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
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  create(@Body() body: unknown) {
    return this.productsService.create(body);
  }

  @Patch(':kode_produk')
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  update(@Param('kode_produk') kodeProduk: string, @Body() body: unknown) {
    return this.productsService.update(kodeProduk, body);
  }

  @Delete(':kode_produk')
  @Roles('ADMIN', 'OPERATOR', 'PENGURUS')
  delete(@Param('kode_produk') kodeProduk: string) {
    return this.productsService.delete(kodeProduk);
  }
}
