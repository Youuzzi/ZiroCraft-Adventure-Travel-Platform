import { Module } from '@nestjs/common';
import { OutboxService } from './service.js';

@Module({
  providers: [OutboxService],
  exports: [OutboxService],
})
export class OutboxModule {}
