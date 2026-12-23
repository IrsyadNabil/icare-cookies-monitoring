import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ProductsService } from './products.service';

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
  create(@Body() body: unknown) {
    return this.productsService.create(body);
  }

  @Patch(':kode_produk')
  update(@Param('kode_produk') kodeProduk: string, @Body() body: unknown) {
    return this.productsService.update(kodeProduk, body);
  }

  @Delete(':kode_produk')
  delete(@Param('kode_produk') kodeProduk: string) {
    return this.productsService.delete(kodeProduk);
  }
}
