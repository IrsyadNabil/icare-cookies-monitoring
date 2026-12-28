import { Module } from '@nestjs/common';
import { OutflowsController } from './outflows.controller';
import { OutflowsService } from './outflows.service';

@Module({
  controllers: [OutflowsController],
  providers: [OutflowsService],
  exports: [OutflowsService],
})
export class OutflowsModule {}
