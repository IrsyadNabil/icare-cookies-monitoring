import { Module } from '@nestjs/common';
import { PerlengkapanController } from './perlengkapan.controller';
import { PerlengkapanService } from './perlengkapan.service';

@Module({
  controllers: [PerlengkapanController],
  providers: [PerlengkapanService],
  exports: [PerlengkapanService],
})
export class PerlengkapanModule {}
