import { Module } from '@nestjs/common';
import { BahanBakuController } from './bahan-baku.controller';
import { BahanBakuService } from './bahan-baku.service';

@Module({
  controllers: [BahanBakuController],
  providers: [BahanBakuService],
  exports: [BahanBakuService],
})
export class BahanBakuModule {}
