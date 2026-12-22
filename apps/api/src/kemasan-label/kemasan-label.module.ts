import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { KemasanLabelController } from './kemasan-label.controller';
import { KemasanLabelService } from './kemasan-label.service';

@Module({
  controllers: [KemasanLabelController],
  providers: [KemasanLabelService, PrismaService],
})
export class KemasanLabelModule {}
