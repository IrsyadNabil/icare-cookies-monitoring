import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { KemasanLabelModule } from './kemasan-label/kemasan-label.module';

@Module({
  imports: [KemasanLabelModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
