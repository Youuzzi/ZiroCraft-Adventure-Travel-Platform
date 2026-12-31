import { Module } from '@nestjs/common';
import { PublicAccessGrantService } from './grant.service.js';

@Module({
  providers: [PublicAccessGrantService],
  exports: [PublicAccessGrantService],
})
export class PublicAccessModule {}
