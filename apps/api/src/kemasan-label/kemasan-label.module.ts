import { Module } from '@nestjs/common';
import { KemasanLabelController } from './kemasan-label.controller';
import { KemasanLabelService } from './kemasan-label.service';

@Module({
  controllers: [KemasanLabelController],
  providers: [KemasanLabelService],
})
export class KemasanLabelModule {}