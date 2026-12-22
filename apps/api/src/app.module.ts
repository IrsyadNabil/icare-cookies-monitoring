import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { BatchesModule } from './batches/batches.module';
import { ProductsModule } from './products/products.module';

@Module({
  imports: [PrismaModule, ProductsModule, BatchesModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
